import csv
import io
from datetime import date
from typing import Any
from urllib.parse import unquote

from fastapi import APIRouter, Depends, Header, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, StrictFloat, StrictInt
from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm.exc import StaleDataError

from app.buying.catalog import CATALOG, NEXT, REPORTS
from app.buying.models import BuyingAttachment, BuyingEvent, BuyingLine, BuyingPosting, BuyingRecord
from app.buying import storage
from app.services.file_storage import InvoiceStorageError
from app.buying import service as s
from app.buying.reports import report, summary
from app.database import get_db
from app.security import require_roles

router = APIRouter(prefix="/api/buying", tags=["Buying"])
access = require_roles(
    "CFO", "Purchase User", "Purchase Manager", "System Manager",
    "ADMIN", "CEO", "BUYING_HEAD", "BUYING_EMPLOYEE", "EMPLOYEE", "FINANCE_HEAD"
)
MANAGERS = {"CFO", "Purchase Manager", "System Manager", "ADMIN", "CEO", "BUYING_HEAD", "FINANCE_HEAD"}


class LineInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    item_id: int = Field(gt=0)
    warehouse_id: int | None = Field(default=None, gt=0)
    source_line_id: int | None = Field(default=None, gt=0)
    qty: str | StrictFloat | StrictInt
    rate: str | StrictFloat | StrictInt = "0"
    discount: str | StrictFloat | StrictInt = "0"
    tax: str | StrictFloat | StrictInt = "0"
    description: str = Field(default="", max_length=1000)


class RecordInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    data: dict[str, Any] = Field(default_factory=dict)
    items: list[LineInput] = Field(default_factory=list, max_length=100)
    version: int | None = Field(default=None, ge=1)


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: str
    version: int = Field(ge=1)
    target: str | None = None
    reason: str = Field(default="", max_length=1000)


def company_name(company: str = Query(min_length=1, max_length=200)):
    company = company.strip()
    if not company or company == "__site__":
        s.fail("Select a company")
    return company


def manage(actor):
    if not {r.name for r in actor.roles}.intersection(MANAGERS):
        s.fail("Purchase Manager or CFO access is required for this action", 403)


def buying_db(db: Session = Depends(get_db)):
    try:
        yield db
    except (IntegrityError, StaleDataError):
        db.rollback()
        s.fail("This name, item code, supplier invoice, or record version conflicts with an existing record. Refresh before retrying.", 409)
    except OperationalError:
        db.rollback()
        s.fail("Buying is processing another update. Refresh and retry.", 409)


def csv_response(rows, filename):
    out = io.StringIO(newline="")
    columns = list(dict.fromkeys(k for row in rows for k in row)) or ["No records"]
    writer = csv.DictWriter(out, fieldnames=columns)
    writer.writeheader()
    for row in rows:
        # Prevent exported user text being interpreted as spreadsheet formulas.
        writer.writerow({k: "'" + v if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")) else v for k, v in row.items()})
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{filename}.csv"'})


@router.get("/catalog")
def catalog(actor=Depends(access)):
    return dict(kinds=CATALOG, reports=REPORTS, next=NEXT,
        can_manage=bool({r.name for r in actor.roles}.intersection(MANAGERS)))


@router.get("/lookups")
def lookups(company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    return {kind: [dict(id=r.id, title=r.title, data=r.data) for r in s.records(db, company, kind)
        if not r.archived and not r.data.get("disabled") and r.data.get("enabled") is not False]
        for kind in s.MASTERS if kind != "settings"}


@router.get("/summary")
def get_summary(company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    return summary(db, company)


@router.get("/records/{kind}")
def list_records(kind: str, q: str = "", status: str = "", archived: bool = False,
    page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), export: bool = False,
    company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    s.definition(kind)
    rows = [r for r in s.records(db, company, kind) if r.archived == archived]
    if q.strip():
        q = q.strip().casefold()
        def matches(r):
            supplier = db.get(BuyingRecord, r.data["supplier_id"]) if r.data.get("supplier_id") else None
            text = " ".join([r.title, s.code(r), supplier.title if supplier else "", str(r.data)]).casefold()
            return all(word in text for word in q.split())
        rows = [r for r in rows if matches(r)]
    if status:
        rows = [r for r in rows if s.status(db, r) == status]
    if export:
        rows = [s.serialize(db, r) for r in rows]
        return csv_response([{**{k:v for k,v in r["data"].items() if not k.startswith("_")}, "code":r["code"], "title":r["title"], "status":r["status"], "supplier":r["supplier_name"],
            "currency":r["data"].get("currency", ""), "grand_total":r["grand_total"]} for r in rows], "buying-" + kind)
    return dict(rows=[s.serialize(db, r) for r in rows[(page-1)*page_size:page*page_size]], total=len(rows), page=page)


@router.post("/records/{kind}", status_code=201)
def create_record(kind: str, payload: RecordInput, company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    spec = s.definition(kind)
    if kind == "settings":
        manage(actor)
    s.lock(db)
    data = s.validate_data(db, kind, payload.data, company)
    row = BuyingRecord(company=s.scope(kind, company), kind=kind, title=payload.title, data=data)
    row.identity = s.identity(row)
    s.make_lines(db, row, payload.items, company)
    s.validate_links(db, row)
    db.add(row)
    try:
        s.event(db, row, actor, "Created")
        s.commit(db)
    except Exception as exc:
        from sqlalchemy.exc import IntegrityError
        if isinstance(exc, IntegrityError):
            db.rollback()
            s.fail("This name, item code, settings record, or supplier invoice already exists", 409)
        raise
    return s.serialize(db, row)


@router.get("/record/{record_id}")
def detail(record_id: int, company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    row = s.find(db, record_id, company)
    events = db.scalars(select(BuyingEvent).where(BuyingEvent.record_id == row.id).order_by(BuyingEvent.id.desc())).all()
    related = s.dependent_records(db, row)
    source_ids = {p.record_id for l in row.lines for p in s.ancestors(db, l)}
    return dict(record=s.serialize(db, row), events=[dict(id=e.id, actor=e.actor_name, action=e.action,
        snapshot=e.snapshot, created_at=e.created_at.isoformat()) for e in events],
        related=[dict(id=r.id, kind=r.kind, title=r.title, code=s.code(r)) for r in related],
        sources=[dict(id=r.id, kind=r.kind, title=r.title, code=s.code(r)) for r in (db.get(BuyingRecord, i) for i in source_ids)],
        attachments=[dict(id=a.id, filename=a.filename, content_type=a.content_type, size=a.size, actor=a.actor_name,
            created_at=a.created_at.isoformat()) for a in db.scalars(select(BuyingAttachment).where(BuyingAttachment.record_id==row.id)).all()],
        postings=[dict(account=p.account, quantity=str(p.quantity), debit=str(p.debit), credit=str(p.credit), currency=p.currency, reversal=p.reversal)
            for p in db.scalars(select(BuyingPosting).where(BuyingPosting.record_id == row.id).order_by(BuyingPosting.id)).all()])


@router.post("/record/{record_id}/attachments", status_code=201)
async def upload_attachment(record_id: int, request: Request,
    x_record_version: int = Header(ge=1), x_file_name: str = Header(min_length=1, max_length=2048),
    company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    row = s.find(db, record_id, company)
    if row.docstatus == 2 or row.archived or row.kind == "settings":
        s.fail("Supporting files require an active Buying record")
    s.check_version(row, x_record_version)
    try:
        stored = await storage.store(request.stream(), unquote(x_file_name), request.headers.get("content-type", ""))
    except InvoiceStorageError as exc:
        s.fail(str(exc), exc.status_code)
    try:
        s.lock(db)
        row = s.find(db, record_id, company)
        s.check_version(row, x_record_version)
        if row.docstatus == 2 or row.archived:
            s.fail("The record was cancelled or archived while the file was uploading", 409)
        attachment = BuyingAttachment(record_id=row.id, actor_id=actor.id, actor_name=actor.username, **stored)
        db.add(attachment)
        row.version += 1
        s.event(db, row, actor, "Attached file: " + stored["filename"])
        s.commit(db)
        return dict(id=attachment.id, filename=attachment.filename)
    except Exception:
        storage.discard(stored["storage_key"])
        raise


@router.get("/attachment/{attachment_id}/download")
def download_attachment(attachment_id: int, company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    attachment = db.get(BuyingAttachment, attachment_id)
    if not attachment:
        s.fail("Supporting file not found", 404)
    s.find(db, attachment.record_id, company)
    try:
        path = storage.resolve(attachment.storage_key)
    except FileNotFoundError:
        s.fail("Supporting file is missing from private storage", 404)
    return FileResponse(path, media_type=attachment.content_type, filename=attachment.filename,
        headers={"X-Content-Type-Options":"nosniff", "Cache-Control":"private, no-store"})


@router.put("/record/{record_id}")
def edit(record_id: int, payload: RecordInput, company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    s.lock(db)
    row = s.find(db, record_id, company)
    s.check_version(row, payload.version)
    if row.kind == "settings":
        manage(actor)
    if row.docstatus != 0 or row.archived:
        s.fail("Only active drafts or master records can be edited", 409)
    data = s.validate_data(db, row.kind, payload.data, company, row)
    s.validate_master_change(db, row, data)
    row.data, row.title = data, payload.title
    row.identity = s.identity(row)
    s.make_lines(db, row, payload.items, company)
    s.validate_links(db, row)
    # A no-op save still advances the version and records the actor.
    row.version += 1
    s.event(db, row, actor, "Updated")
    s.commit(db)
    return s.serialize(db, row)


@router.post("/record/{record_id}/action")
def action(record_id: int, payload: Action, company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    s.lock(db)
    row = s.find(db, record_id, company)
    s.check_version(row, payload.version)
    a = payload.action
    if a == "convert":
        if payload.target not in CATALOG:
            s.fail("Choose a valid next purchasing document")
        new = s.convert(db, row, payload.target, actor, company)
        s.commit(db)
        return s.serialize(db, new)
    if a == "amend":
        manage(actor)
        if row.docstatus != 2:
            s.fail("Only cancelled documents can be amended")
        if db.scalar(select(BuyingRecord.id).where(BuyingRecord.amended_from == row.id, BuyingRecord.docstatus != 2, BuyingRecord.archived.is_(False))):
            s.fail("An active amendment already exists", 409)
        new = BuyingRecord(company=company, kind=row.kind, title=row.title, data={k:v for k,v in row.data.items() if not k.startswith("_")},
            identity=__import__("uuid").uuid4().hex, amended_from=row.id)
        for l in row.lines:
            new.lines.append(BuyingLine(position=l.position, item_id=l.item_id, warehouse_id=l.warehouse_id,
                qty=l.qty, rate=l.rate, discount=l.discount, tax=l.tax, description=l.description, source_line_id=l.source_line_id))
        db.add(new)
        s.event(db, new, actor, "Amended from " + s.code(row))
        s.commit(db)
        return s.serialize(db, new)
    if a in {"submit", "cancel", "hold", "resume", "close", "reopen", "archive", "restore"}:
        manage(actor)
    else:
        s.fail("Unknown Buying action")
    if a == "submit":
        if row.docstatus != 0 or row.archived or not CATALOG[row.kind]["transaction"]:
            s.fail("Only an active draft purchasing document can be submitted", 409)
        s.validate_data(db, row.kind, row.data, company, row)
        if not row.lines:
            s.fail("Add at least one item")
        s.validate_links(db, row, submit=True)
        s.validate_stock_return(db, row)
        row.identity = s.identity(row)
        s.freeze_names(db, row)
        row.docstatus = 1
        s.post(db, row)
    elif a == "cancel":
        if row.docstatus != 1:
            s.fail("Only submitted documents can be cancelled", 409)
        if not payload.reason.strip():
            s.fail("Enter the reason for cancellation")
        if s.dependent_records(db, row):
            s.fail("Cancel or archive downstream documents first", 409)
        s.validate_return_cancellation(db, row)
        if row.kind == "purchase-receipt":
            for l in row.lines:
                if s.stock_quantity(db, company, l.item_id, l.warehouse_id) < l.qty:
                    s.fail("Cancellation would make Buying stock negative", 409)
        row.docstatus = 2
        row.identity = "cancelled:" + __import__("uuid").uuid4().hex
        s.post(db, row, reversal=True)
    elif a in {"hold", "resume", "close", "reopen"}:
        if row.kind != "purchase-order" or row.docstatus != 1:
            s.fail("This action requires a submitted purchase order")
        expected = {"hold": "Open", "resume": "Hold", "close": "Open", "reopen": "Closed"}[a]
        if row.state != expected:
            s.fail("The order's state changed; reload it", 409)
        row.state = {"hold": "Hold", "resume": "Open", "close": "Closed", "reopen": "Open"}[a]
    elif a == "archive":
        if row.kind == "settings" or row.docstatus != 0 or row.archived:
            s.fail("Only active masters and drafts can be archived")
        if s.dependent_records(db, row):
            s.fail("This record is used by other active Buying records", 409)
        row.archived = True
    elif a == "restore":
        if not row.archived:
            s.fail("This record is already active")
        row.archived = False
    row.version += 1
    s.event(db, row, actor, a.title() + (": " + payload.reason.strip() if payload.reason.strip() else ""))
    s.commit(db)
    return s.serialize(db, row)


@router.get("/report/{name}")
def get_report(name: str, start: date | None = None, end: date | None = None,
    supplier_id: int | None = None, currency: str | None = None, export: bool = False,
    company=Depends(company_name), actor=Depends(access), db: Session = Depends(buying_db)):
    result = report(db, company, name, start, end, supplier_id, currency)
    return csv_response(result["rows"], name) if export else result

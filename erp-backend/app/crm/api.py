import csv
import io
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import String, delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.crm.catalog import CATALOG, CLOSED, TRANSACTIONAL
from app.crm.models import CRMEmailIdentity, CRMEvent, CRMRecord, utcnow

router = APIRouter(prefix="/api/crm", tags=["CRM"])


class RecordInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    status: str = Field(default="", max_length=50)
    owner: str = Field(default="", max_length=200)
    next_action: str = Field(default="", max_length=500)
    due_date: date | None = None
    party_id: int | None = Field(default=None, gt=0)
    data: dict[str, Any] = Field(default_factory=dict)
    version: int | None = Field(default=None, ge=1)


class ActionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = Field(ge=1)


def company_name(company: str = Query(min_length=1, max_length=200)):
    if not company.strip():
        raise HTTPException(422, "Company is required")
    return company.strip()


def definition(kind):
    if kind not in CATALOG:
        raise HTTPException(404, "Unknown CRM record type")
    return CATALOG[kind]


def find(db, record_id, company):
    record = db.get(CRMRecord, record_id)
    if not record or record.company != company:
        raise HTTPException(404, "CRM record not found")
    return record


def code(record):
    return f"CRM-{record.kind.upper()}-{record.id:06d}"


def serialize(record, db):
    party = db.get(CRMRecord, record.party_id) if record.party_id else None
    return dict(id=record.id, code=code(record), kind=record.kind,
                company=record.company, title=record.title, status=record.status,
                owner=record.owner, next_action=record.next_action, due_date=record.due_date,
                party_id=record.party_id, party_title=party.title if party else "",
                party_kind=party.kind if party else "", data=record.data,
                archived=record.archived, version=record.version,
                created_at=record.created_at, updated_at=record.updated_at)


def event(db, record, action, detail=""):
    db.add(CRMEvent(record_id=record.id, action=action, detail=detail))


def settings(db, company):
    row = db.scalar(select(CRMRecord).where(CRMRecord.company == company,
                     CRMRecord.kind == "crm-settings", CRMRecord.archived.is_(False)))
    return row.data if row else {}


def email_key(record):
    email = str(record.data.get("email", "")).strip().casefold()
    return f"{record.company}\x1f{record.kind}\x1f{email}" if email else None


def sync_identity(db, record):
    db.execute(delete(CRMEmailIdentity).where(CRMEmailIdentity.record_id == record.id))
    if CATALOG[record.kind]["singleton"] and not record.archived:
        db.add(CRMEmailIdentity(key=f"{record.company}\x1fsingleton\x1f{record.kind}", record_id=record.id))
        return
    allow_duplicates = record.kind == "lead" and settings(db, record.company).get("allow_duplicate_lead_emails", False)
    if record.kind not in {"lead", "customer"} or allow_duplicates or record.archived:
        return
    key = email_key(record)
    if key:
        # Catch duplicates previously allowed by a CRM setting, too.
        others = db.scalars(select(CRMRecord).where(CRMRecord.company == record.company,
                           CRMRecord.kind == record.kind, CRMRecord.id != record.id,
                           CRMRecord.archived.is_(False))).all()
        if any(email_key(other) == key for other in others):
            raise HTTPException(409, "This email is already used. Open the existing record instead.")
        db.add(CRMEmailIdentity(key=key, record_id=record.id))


def commit(db):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A matching record was saved by another request. Refresh and use that record.")


def validate(db, kind, payload, company, old=None):
    spec = definition(kind)
    payload.status = payload.status or spec["default_status"]
    if payload.status not in spec["statuses"]:
        raise HTTPException(422, "Invalid status for this record type")
    allowed = {f["key"] for f in spec["fields"]}
    unknown = set(payload.data) - allowed
    if unknown:
        raise HTTPException(422, "Unknown fields: " + ", ".join(sorted(unknown)))
    for f in spec["fields"]:
        value = payload.data.get(f["key"])
        if isinstance(value, str):
            value = value.strip()
            payload.data[f["key"]] = value
        if f["required"] and (value is None or value == "" or value == []):
            raise HTTPException(422, f'{f["label"]} is required')
        if value is None or value == "":
            continue
        if f["type"] == "checkbox":
            if not isinstance(value, bool):
                raise HTTPException(422, f'{f["label"]} must be true or false')
        elif f["type"] == "maintenance-items":
            if not isinstance(value, list) or not value:
                raise HTTPException(422, "Add at least one maintenance item")
            for item in value:
                if not isinstance(item, dict) or not isinstance(item.get("item"), str) or not item["item"].strip() or len(item["item"]) > 200 or not item.get("scheduled_date"):
                    raise HTTPException(422, "Each maintenance item needs a name and scheduled date")
                try:
                    scheduled = date.fromisoformat(str(item["scheduled_date"]))
                    if payload.data.get("start_date") and scheduled < date.fromisoformat(payload.data["start_date"]):
                        raise ValueError()
                    if payload.data.get("end_date") and scheduled > date.fromisoformat(payload.data["end_date"]):
                        raise ValueError()
                except (ValueError, TypeError):
                    raise HTTPException(422, "Maintenance visit dates must fall within the schedule dates")
        elif f["type"] in {"money", "percent"}:
            try:
                number = Decimal(str(value))
                if not number.is_finite() or number < 0 or number > Decimal("999999999999999.99"):
                    raise ValueError()
                if f["type"] == "percent" and number > 100:
                    raise ValueError()
                if f["type"] == "money" and number != number.quantize(Decimal("0.01")):
                    raise ValueError()
                payload.data[f["key"]] = str(number)  # exact decimal representation
            except (InvalidOperation, ValueError):
                raise HTTPException(422, f'{f["label"]} must be a valid non-negative number' + (" from 0 to 100" if f["type"] == "percent" else " with at most 2 decimal places"))
        elif not isinstance(value, str) or len(value) > 20000:
            raise HTTPException(422, f'{f["label"]} must be text (maximum 20,000 characters)')
        elif f["type"] == "email" and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise HTTPException(422, "Enter a valid email address")
        elif f["type"] == "select" and value not in f["options"]:
            raise HTTPException(422, f'Invalid {f["label"].lower()}')
        elif f["type"] in {"date", "datetime-local"}:
            try:
                date.fromisoformat(value) if f["type"] == "date" else datetime.fromisoformat(value)
            except ValueError:
                raise HTTPException(422, f'Invalid {f["label"].lower()}')
        elif f["type"] == "lookup":
            if value not in f["options"]:
                exists = db.scalar(select(CRMRecord.id).where(CRMRecord.company == company,
                                   CRMRecord.kind.in_(f["reference"]), CRMRecord.title == value,
                                   CRMRecord.archived.is_(False), CRMRecord.status.in_(["Active", "Planned"])))
                # Existing historical values remain valid after a lookup is retired.
                if not exists and (not old or old.data.get(f["key"]) != value):
                    raise HTTPException(422, f'Select an active {f["label"].lower()} from CRM setup first')
    if payload.data.get("start_date") and payload.data.get("end_date") and payload.data["end_date"] < payload.data["start_date"]:
        raise HTTPException(422, "End date must be on or after start date")
    if payload.party_id:
        party = find(db, payload.party_id, company)
        if party.archived or party.kind not in spec["party"] or (old and party.id == old.id):
            raise HTTPException(422, "Select a valid active related record")
        if party.status in {"Disabled", "Inactive", "Do Not Contact"} and (not old or old.party_id != party.id):
            raise HTTPException(422, "This related record is inactive or must not be contacted")
    elif spec["party"] and kind not in {"customer", "contact", "activity", "appointment", "communication"}:
        raise HTTPException(422, "A related customer, lead or prospect is required")
    if kind in {"lead", "opportunity"} and payload.status in {"Opportunity", "Quotation", "Converted", "Lost Quotation"}:
        if not old or payload.status != old.status:
            raise HTTPException(422, "This status comes from a linked transaction. Use the conversion action; quotations and confirmed orders require Selling integration.")
    if kind == "opportunity" and payload.status in {"Lost", "Closed"} and not payload.data.get("lost_reason"):
        raise HTTPException(422, "Record a reason before closing or marking a deal lost")
    if kind == "opportunity":
        if payload.status == "Lost":
            payload.data["outcome"] = "Lost"
        elif payload.status == "Closed":
            if payload.data.get("outcome") not in {"Won", "Lost"}:
                raise HTTPException(422, "Choose Won or Lost as the sales outcome before closing this deal")
        elif payload.data.get("outcome") in {"Won", "Lost"}:
            raise HTTPException(422, "Close the deal or mark it lost before recording a final sales outcome")
    if kind == "service-request" and payload.status in {"Resolved", "Closed"} and not payload.data.get("resolution"):
        raise HTTPException(422, "Record the resolution before resolving or closing a request")
    if kind == "warranty-claim" and payload.status == "Closed" and not payload.data.get("resolution"):
        raise HTTPException(422, "Record the resolution before closing a warranty claim")
    if old and kind in TRANSACTIONAL:
        if old.status == "Cancelled":
            raise HTTPException(422, "Cancelled documents cannot be edited. Create a new draft.")
        if old.status == "Submitted" and (payload.status != "Cancelled" or any([
            payload.title != old.title, payload.owner != old.owner, payload.party_id != old.party_id,
            payload.data != old.data, payload.next_action != old.next_action, payload.due_date != old.due_date])):
            raise HTTPException(422, "Submitted maintenance documents are read-only. Cancel before creating a revised draft.")
    elif not old and kind in TRANSACTIONAL and payload.status != "Draft":
        raise HTTPException(422, "Create the maintenance document as a draft before submitting it")
    return payload


def reserve(db, record, version, allow_archived=False):
    if record.archived and not allow_archived:
        raise HTTPException(422, "Restore the archived record before editing it")
    result = db.execute(update(CRMRecord).where(CRMRecord.id == record.id,
                        CRMRecord.version == version).values(version=version + 1, updated_at=utcnow()),
                        execution_options={"synchronize_session": False})
    if result.rowcount != 1:
        raise HTTPException(409, "This record changed. Refresh before saving your changes.")
    db.refresh(record)


def insert(db, kind, payload, company):
    payload = validate(db, kind, payload, company)
    spec = definition(kind)
    if spec["singleton"] and db.scalar(select(CRMRecord.id).where(CRMRecord.company == company,
                       CRMRecord.kind == kind, CRMRecord.archived.is_(False))):
        raise HTTPException(409, "Settings already exist. Edit the existing settings record.")
    row = CRMRecord(kind=kind, company=company, **payload.model_dump(exclude={"version"}))
    db.add(row)
    db.flush()
    sync_identity(db, row)
    event(db, row, "Created")
    return row


@router.get("/catalog")
def catalog():
    return CATALOG


@router.get("/lookups")
def lookups(company: str = Depends(company_name), db: Session = Depends(get_db)):
    rows = db.scalars(select(CRMRecord).where(CRMRecord.company == company, CRMRecord.archived.is_(False)).order_by(CRMRecord.title)).all()
    return [dict(id=r.id, kind=r.kind, title=r.title, status=r.status, data=r.data) for r in rows]


def filtered_query(company, kind, search, status, archived):
    query = select(CRMRecord).where(CRMRecord.company == company, CRMRecord.kind == kind, CRMRecord.archived == archived)
    if search.strip():
        term = "%" + search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(or_(CRMRecord.title.ilike(term, escape="\\"), CRMRecord.owner.ilike(term, escape="\\"),
                                CRMRecord.data.cast(String).ilike(term, escape="\\")))
    if status:
        query = query.where(CRMRecord.status == status)
    return query


@router.get("/records/{kind}")
def list_records(kind: str, company: str = Depends(company_name), search: str = "", status: str = "",
                 archived: bool = False, offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100), db: Session = Depends(get_db)):
    definition(kind)
    query = filtered_query(company, kind, search, status, archived)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(CRMRecord.updated_at.desc(), CRMRecord.id.desc()).offset(offset).limit(limit)).all()
    return dict(items=[serialize(r, db) for r in rows], total=total)


@router.get("/export/{kind}")
def export_records(kind: str, company: str = Depends(company_name), search: str = "", status: str = "", archived: bool = False, db: Session = Depends(get_db)):
    spec = definition(kind)
    rows = db.scalars(filtered_query(company, kind, search, status, archived).order_by(CRMRecord.id)).all()
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(["ID", "Name", "Status", "Owner", "Next action", "Due date", "Related record"] + [f["label"] for f in spec["fields"]])
    def safe(value):
        value = str(value if value is not None else "")
        return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) else value
    for r in rows:
        party = db.get(CRMRecord, r.party_id) if r.party_id else None
        writer.writerow([safe(v) for v in [code(r), r.title, r.status, r.owner, r.next_action, r.due_date, party.title if party else ""] + [r.data.get(f["key"], "") for f in spec["fields"]]])
    return Response("\ufeff" + output.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="crm-{kind}.csv"'})


@router.post("/records/{kind}", status_code=201)
def create_record(kind: str, payload: RecordInput, company: str = Depends(company_name), db: Session = Depends(get_db)):
    row = insert(db, kind, payload, company)
    commit(db)
    db.refresh(row)
    return serialize(row, db)


@router.get("/record/{record_id}")
def get_record(record_id: int, company: str = Depends(company_name), db: Session = Depends(get_db)):
    row = find(db, record_id, company)
    events = db.scalars(select(CRMEvent).where(CRMEvent.record_id == row.id).order_by(CRMEvent.id.desc())).all()
    # A customer's relationship view includes its originating lead/prospect and
    # that source's deals, without copying or reparenting the original records.
    anchors = {row.id}
    if row.kind == "customer" and row.party_id:
        anchors.add(row.party_id)
    if row.kind in {"lead", "prospect"}:
        anchors.update(db.scalars(select(CRMRecord.id).where(CRMRecord.company == company,
                       CRMRecord.kind == "customer", CRMRecord.party_id == row.id, CRMRecord.archived.is_(False))).all())
    related = db.scalars(select(CRMRecord).where(CRMRecord.company == company, CRMRecord.archived.is_(False),
                        CRMRecord.id != row.id, or_(CRMRecord.party_id.in_(anchors), CRMRecord.id == row.party_id))
                        .order_by(CRMRecord.updated_at.desc())).all()
    if row.kind == "customer" and related:
        related_ids = {r.id for r in related}
        activities = db.scalars(select(CRMRecord).where(CRMRecord.company == company,
                      CRMRecord.archived.is_(False), CRMRecord.kind.in_(["activity", "communication", "appointment"]),
                      CRMRecord.party_id.in_(related_ids), ~CRMRecord.id.in_(related_ids))).all()
        related.extend(activities)
    return dict(record=serialize(row, db), events=[dict(id=e.id, action=e.action, detail=e.detail, created_at=e.created_at) for e in events],
                related=[serialize(r, db) for r in related])


@router.put("/record/{record_id}")
def update_record(record_id: int, payload: RecordInput, company: str = Depends(company_name), db: Session = Depends(get_db)):
    row = find(db, record_id, company)
    if payload.version is None:
        raise HTTPException(422, "Record version is required")
    payload = validate(db, row.kind, payload, company, row)
    previous = {k: getattr(row, k) for k in ["title", "status", "owner", "next_action", "due_date", "party_id", "data"]}
    reserve(db, row, payload.version)
    for key, value in payload.model_dump(exclude={"version"}).items():
        setattr(row, key, value)
    sync_identity(db, row)
    labels = {f["key"]: f["label"] for f in CATALOG[row.kind]["fields"]}
    changes = []
    for key in previous:
        if key == "data":
            for field_key in set(previous[key]) | set(row.data):
                before, after = previous[key].get(field_key), row.data.get(field_key)
                if before != after:
                    changes.append(f"{labels.get(field_key, field_key)}: {before if before is not None else '—'} → {after if after is not None else '—'}")
        elif previous[key] != getattr(row, key):
            changes.append(f"{key.replace('_', ' ').capitalize()}: {previous[key] or '—'} → {getattr(row, key) or '—'}")
    event(db, row, "Updated", "\n".join(changes) or "Record saved without field changes")
    commit(db)
    db.refresh(row)
    return serialize(row, db)


@router.post("/record/{record_id}/archive")
def archive_record(record_id: int, payload: ActionInput, company: str = Depends(company_name), db: Session = Depends(get_db)):
    row = find(db, record_id, company)
    if row.kind in TRANSACTIONAL and row.status == "Submitted":
        raise HTTPException(422, "Cancel a submitted document before archiving")
    if not row.archived:
        child = db.scalar(select(CRMRecord.id).where(CRMRecord.party_id == row.id, CRMRecord.archived.is_(False)))
        if child:
            raise HTTPException(409, "This record has active linked records. Keep it available or archive those records first.")
    was_archived = row.archived
    if was_archived and row.party_id and find(db, row.party_id, company).archived:
        raise HTTPException(409, "Restore the related record first")
    reserve(db, row, payload.version, allow_archived=True)
    row.archived = not was_archived
    sync_identity(db, row)
    event(db, row, "Archived" if row.archived else "Restored")
    commit(db)
    return serialize(row, db)


@router.post("/record/{record_id}/create-deal", status_code=201)
def create_deal(record_id: int, payload: ActionInput, company: str = Depends(company_name), db: Session = Depends(get_db)):
    lead = find(db, record_id, company)
    if lead.kind != "lead" or lead.status == "Do Not Contact" or lead.data.get("qualification_status") != "Qualified":
        raise HTTPException(422, "Qualify an active lead before creating a deal")
    reserve(db, lead, payload.version)
    existing = db.scalar(select(CRMRecord).where(CRMRecord.kind == "opportunity", CRMRecord.party_id == lead.id,
                         CRMRecord.archived.is_(False), ~CRMRecord.status.in_(CLOSED)))
    if existing:
        raise HTTPException(409, "This lead already has an open deal. Open it from Related records.")
    row = insert(db, "opportunity", RecordInput(title=lead.title, party_id=lead.id, owner=lead.owner,
                 next_action=lead.next_action, due_date=lead.due_date, data={"amount": "0", "currency": settings(db, company).get("default_currency", "PKR"),
                 "sales_stage": "Qualification", "probability": "0", "outcome": "In progress", "notes": lead.data.get("notes", "")}), company)
    lead.status = "Opportunity"
    event(db, lead, "Deal created", code(row))
    event(db, row, "Linked to lead", code(lead))
    commit(db)
    return serialize(row, db)


@router.post("/record/{record_id}/create-customer", status_code=201)
def create_customer(record_id: int, payload: ActionInput, company: str = Depends(company_name), db: Session = Depends(get_db)):
    source = find(db, record_id, company)
    if source.kind not in {"lead", "prospect"} or source.status == "Do Not Contact":
        raise HTTPException(422, "Create a customer from an active lead or prospect")
    reserve(db, source, payload.version)
    existing = db.scalar(select(CRMRecord).where(CRMRecord.kind == "customer", CRMRecord.party_id == source.id, CRMRecord.archived.is_(False)))
    if existing:
        raise HTTPException(409, "A customer is already linked to this record. Open Related records.")
    row = insert(db, "customer", RecordInput(title=source.data.get("organization") or source.title, party_id=source.id,
                 owner=source.owner, data={"customer_type": "Company" if source.data.get("organization") or source.kind == "prospect" else "Individual",
                 "email": source.data.get("email", ""), "phone": source.data.get("phone", ""), "notes": source.data.get("notes", "")}), company)
    event(db, source, "Customer created", code(row) + "; no sale or payment recorded")
    event(db, row, "Created from " + source.kind, code(source))
    commit(db)
    return serialize(row, db)


@router.get("/summary")
def summary(company: str = Depends(company_name), as_of_date: date | None = Query(None, alias="today"), db: Session = Depends(get_db)):
    rows = db.scalars(select(CRMRecord).where(CRMRecord.company == company, CRMRecord.archived.is_(False))).all()
    today = as_of_date or datetime.now(timezone.utc).date()
    open_rows = [r for r in rows if r.status not in CLOSED]
    deals = [r for r in open_rows if r.kind == "opportunity"]
    currencies = defaultdict(Decimal)
    weighted = defaultdict(Decimal)
    for r in deals:
        currency = r.data.get("currency", "PKR")
        amount = Decimal(str(r.data.get("amount", 0)))
        currencies[currency] += amount
        weighted[currency] += amount * Decimal(str(r.data.get("probability") or 0)) / 100
    followups = sorted([r for r in open_rows if r.due_date and r.due_date <= today], key=lambda r: (r.due_date, r.id))
    stages = Counter(r.data.get("sales_stage") or "Not set" for r in deals)
    by_owner = Counter((r.owner or "Unassigned") for r in open_rows if r.kind in {"lead", "opportunity", "service-request", "activity"})
    return dict(counts=dict(leads=sum(r.kind == "lead" for r in open_rows), deals=len(deals),
                customers=sum(r.kind == "customer" and r.status == "Active" for r in rows),
                service=sum(r.kind == "service-request" for r in open_rows),
                overdue=sum(r.due_date is not None and r.due_date < today for r in open_rows)),
                pipeline={k: str(v) for k, v in currencies.items()}, weighted={k: str(v.quantize(Decimal("0.01"))) for k, v in weighted.items()},
                stages=dict(stages), owners=dict(by_owner), followups=[serialize(r, db) for r in followups],
                recent=[serialize(r, db) for r in sorted(rows, key=lambda r: r.updated_at, reverse=True)[:6]],
                source_counts=dict(Counter(r.data.get("source") or "Not set" for r in rows if r.kind == "lead")),
                service_status=dict(Counter(r.status for r in rows if r.kind == "service-request")),
                outcomes=dict(Counter(r.data.get("outcome") or ("Lost" if r.status == "Lost" else "In progress") for r in rows if r.kind == "opportunity")),
                lost_reasons=dict(Counter(r.data.get("lost_reason") or "Not set" for r in rows if r.kind == "opportunity" and r.status == "Lost")),
                as_of=utcnow())

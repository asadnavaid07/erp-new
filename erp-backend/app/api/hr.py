from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Literal
from urllib.parse import unquote

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.cash_management import AuditLog
from app.models.hr import HrHelpdeskTicket, TaxDeclaration
from app.models.security import User
from app.security import require_cash_user, require_employee
from app.services import file_storage

router = APIRouter(prefix="/api/hr", tags=["HR & Staff Portal"])
TAX_CATEGORIES = {"Voluntary PF", "Charity / Donation", "Educational Proof", "Life Insurance Premium"}
FINANCE_ROLES = {"CFO", "ADMIN", "CEO", "FINANCE_HEAD", "FINANCE_EMPLOYEE", "HR_OFFICER"}
HR_ROLES = {"HR_OFFICER", "ADMIN", "CEO", "CFO", "FINANCE_HEAD"}
TICKET_CATEGORIES = {
    "Payroll & Tax", "Leaves & Attendance", "Workplace Conduct", "Company Letters",
    "Benefits & Insurance", "General Query",
}


class HelpdeskTicketCreate(BaseModel):
    category: Literal[
        "Payroll & Tax", "Leaves & Attendance", "Workplace Conduct", "Company Letters",
        "Benefits & Insurance", "General Query",
    ]
    subject: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=10000)
    priority: Literal["Low", "Medium", "High", "Urgent"] = "Medium"


def _response(item: TaxDeclaration) -> dict:
    return {
        "id": str(item.id), "employeeId": str(item.employee_id), "employeeName": item.employee_name,
        "fiscalYear": item.fiscal_year, "category": item.category,
        "declaredAmount": float(item.declared_amount), "proofDocument": item.proof_document,
        "status": item.status, "verifiedAmount": float(item.verified_amount),
        "createdAt": item.created_at.isoformat(),
    }


def _ticket_response(item: HrHelpdeskTicket) -> dict:
    return {
        "id": str(item.id), "ticketNo": item.ticket_no, "employeeId": str(item.employee_id),
        "employeeName": item.employee_name, "department": item.department, "category": item.category,
        "subject": item.subject, "description": item.description, "priority": item.priority,
        "status": item.status, "createdAt": item.created_at.strftime("%b %d, %Y %I:%M %p"),
        "resolutionNote": item.resolution_note,
    }


@router.get("/helpdesk/tickets")
def list_helpdesk_tickets(db: Session = Depends(get_db), user: User = Depends(require_cash_user)):
    query = db.query(HrHelpdeskTicket)
    if not any(role.name in HR_ROLES for role in user.roles):
        query = query.filter(HrHelpdeskTicket.employee_id == user.id)
    return [_ticket_response(item) for item in query.order_by(HrHelpdeskTicket.created_at.desc(), HrHelpdeskTicket.id.desc()).all()]


@router.post("/helpdesk/tickets", status_code=status.HTTP_201_CREATED)
def create_helpdesk_ticket(
    payload: HelpdeskTicketCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_employee),
):
    subject = payload.subject.strip()
    description = payload.description.strip()
    if not subject or not description:
        raise HTTPException(status_code=422, detail="Ticket subject and description are required")
    item = HrHelpdeskTicket(
        ticket_no="PENDING", employee_id=user.id, employee_name=user.username,
        category=payload.category, subject=subject, description=description, priority=payload.priority,
    )
    db.add(item)
    db.flush()
    item.ticket_no = f"HD-{item.created_at.year}-{item.id:05d}"
    db.add(AuditLog(
        user_id=user.id, action="SUBMIT", entity_type="HrHelpdeskTicket", entity_id=str(item.id),
        new_values={"ticket_no": item.ticket_no, "category": item.category, "priority": item.priority},
    ))
    db.commit()
    db.refresh(item)
    return _ticket_response(item)


@router.get("/tax-declarations")
def list_tax_declarations(db: Session = Depends(get_db), user: User = Depends(require_cash_user)):
    query = db.query(TaxDeclaration)
    if not any(role.name in FINANCE_ROLES for role in user.roles):
        query = query.filter(TaxDeclaration.employee_id == user.id)
    return [_response(item) for item in query.order_by(TaxDeclaration.created_at.desc(), TaxDeclaration.id.desc()).all()]


@router.post("/tax-declarations", status_code=status.HTTP_201_CREATED)
async def submit_tax_declaration(
    request: Request,
    category: str = Query(..., min_length=1, max_length=60),
    amount: str = Query(..., min_length=1, max_length=30),
    fiscal_year: str = Query(..., min_length=7, max_length=20),
    file_name: str = Header(..., alias="X-File-Name"),
    db: Session = Depends(get_db),
    user: User = Depends(require_employee),
):
    if category not in TAX_CATEGORIES:
        raise HTTPException(status_code=422, detail="Choose a valid tax rebate category")
    try:
        declared_amount = Decimal(amount)
    except InvalidOperation as exc:
        raise HTTPException(status_code=422, detail="Enter a valid declared amount") from exc
    if not declared_amount.is_finite() or declared_amount <= 0 or declared_amount > Decimal("9999999999999999.99"):
        raise HTTPException(status_code=422, detail="Declared amount must be greater than zero")
    if not fiscal_year.startswith("FY "):
        raise HTTPException(status_code=422, detail="Fiscal year must use the FY YYYY-YY format")

    stored = None
    try:
        stored = await file_storage.store_invoice(
            request.stream(), filename=unquote(file_name),
            content_type=request.headers.get("content-type", ""),
        )
        if Path(stored.original_name).suffix.lower() not in {".pdf", ".jpg", ".jpeg"}:
            raise HTTPException(status_code=415, detail="Tax proof must be a PDF or JPG file")
        item = TaxDeclaration(
            employee_id=user.id,
            employee_name=user.username,
            fiscal_year=fiscal_year,
            category=category,
            declared_amount=declared_amount,
            proof_document=stored.original_name,
            file_path=stored.storage_key,
            file_type=stored.content_type,
            file_size=stored.size,
            file_hash=stored.sha256,
        )
        db.add(item)
        db.flush()
        db.add(AuditLog(
            user_id=user.id, action="SUBMIT", entity_type="HrTaxDeclaration", entity_id=str(item.id),
            new_values={"category": category, "declared_amount": str(declared_amount),
                        "fiscal_year": fiscal_year, "proof_sha256": stored.sha256},
        ))
        db.commit()
        db.refresh(item)
        return _response(item)
    except file_storage.InvoiceStorageError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except HTTPException:
        db.rollback()
        if stored:
            file_storage.delete_invoice(stored.storage_key)
        raise
    except IntegrityError as exc:
        db.rollback()
        if stored:
            file_storage.delete_invoice(stored.storage_key)
        raise HTTPException(status_code=409, detail="This receipt has already been submitted") from exc
    except Exception:
        db.rollback()
        if stored:
            file_storage.delete_invoice(stored.storage_key)
        raise


@router.get("/tax-declarations/{declaration_id}/proof")
def download_tax_proof(
    declaration_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_cash_user),
):
    item = db.get(TaxDeclaration, declaration_id)
    if item is None or (item.employee_id != user.id and not any(role.name in FINANCE_ROLES for role in user.roles)):
        raise HTTPException(status_code=404, detail="Tax proof not found")
    try:
        path = file_storage.resolve_invoice_path(item.file_path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Tax proof file not found") from exc
    return FileResponse(path, media_type=item.file_type, filename=item.proof_document,
                        content_disposition_type="attachment")

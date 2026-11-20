from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any, Literal
from urllib.parse import unquote

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.cash_management import AuditLog
from app.models.hr import (
    HrAttendanceRecord, HrExpenseClaim, HrHelpdeskTicket, HrLeaveRequest, HrPortalSnapshot,
    HrTravelRequest, TaxDeclaration,
)
from app.models.security import User
from app.security import EMPLOYEE_ROLE_NAMES, require_employee, require_roles
from app.services import file_storage

router = APIRouter(prefix="/api/hr", tags=["HR & Staff Portal"])
TAX_CATEGORIES = {"Voluntary PF", "Charity / Donation", "Educational Proof", "Life Insurance Premium"}
FINANCE_ROLES = {"CFO", "ADMIN", "CEO", "FINANCE_HEAD", "FINANCE_EMPLOYEE", "HR_OFFICER"}
HR_ROLES = {"HR_OFFICER", "ADMIN", "CEO", "CFO", "FINANCE_HEAD", "SUPERADMIN"}
HR_PORTAL_ROLES = HR_ROLES | {"HR_MANAGER"}
HR_REVIEWER_ROLES = HR_ROLES | {"HR_MANAGER"}
require_hr_portal_user = require_roles(*EMPLOYEE_ROLE_NAMES, *HR_PORTAL_ROLES, "DEPT_HEAD")
require_hr_reviewer = require_roles(*HR_REVIEWER_ROLES)
require_hr_data_manager = require_roles(*HR_REVIEWER_ROLES, "DEPT_HEAD")
TICKET_CATEGORIES = {
    "Payroll & Tax", "Leaves & Attendance", "Workplace Conduct", "Company Letters",
    "Benefits & Insurance", "General Query",
}
PORTAL_SNAPSHOT_MODULES = {"employees", "payroll", "appraisals", "jobs", "candidates", "trainings"}


class HelpdeskTicketCreate(BaseModel):
    category: Literal[
        "Payroll & Tax", "Leaves & Attendance", "Workplace Conduct", "Company Letters",
        "Benefits & Insurance", "General Query",
    ]
    subject: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=10000)
    priority: Literal["Low", "Medium", "High", "Urgent"] = "Medium"


class LeaveRequestCreate(BaseModel):
    leave_type: Literal[
        "Annual Leave", "Casual Leave", "Sick Leave", "Maternity Leave",
        "Compensatory Off", "Unpaid Leave",
    ]
    start_date: date
    end_date: date
    is_half_day: bool = False
    reason: str = Field(min_length=1, max_length=5000)


class LeaveDecision(BaseModel):
    status: Literal["Approved", "Rejected"]
    reason: str | None = Field(default=None, max_length=2000)


class HelpdeskTicketUpdate(BaseModel):
    status: Literal["Open", "In Progress", "Resolved"]
    resolution_note: str | None = Field(default=None, max_length=5000)


class AttendanceCheckIn(BaseModel):
    location: str = Field(default="Web Check-In", min_length=1, max_length=120)


class ExpenseClaimCreate(BaseModel):
    expense_date: date
    category: Literal["Client Meeting", "Travel & Lodging", "Fuel & Transport", "Office Supplies", "Meals"]
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    description: str = Field(min_length=1, max_length=5000)
    has_receipt: bool = False
    receipt_name: str | None = Field(default=None, max_length=255)


class TravelRequestCreate(BaseModel):
    destination: str = Field(min_length=1, max_length=200)
    start_date: date
    end_date: date
    purpose: str = Field(min_length=1, max_length=5000)
    estimated_expense: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    advance_requested: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)


class PortalSnapshotPayload(BaseModel):
    payload: list[dict[str, Any]]


class TaxDeclarationDecision(BaseModel):
    status: Literal["Verified", "Rejected"]
    verified_amount: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    note: str | None = Field(default=None, max_length=2000)


def _local_now() -> datetime:
    # Pakistan observes UTC+05:00 year-round; using a fixed offset also works
    # in Windows test environments that do not ship an IANA timezone database.
    return datetime.now(timezone(timedelta(hours=5))).replace(tzinfo=None)


def _leave_response(item: HrLeaveRequest) -> dict:
    return {
        "id": str(item.id), "employeeId": str(item.employee_id), "employeeName": item.employee_name,
        "department": item.department, "leaveType": item.leave_type,
        "startDate": item.start_date.isoformat(), "endDate": item.end_date.isoformat(),
        "totalDays": float(item.total_days), "isHalfDay": item.is_half_day, "reason": item.reason,
        "status": item.status, "appliedOn": item.applied_on.date().isoformat(),
        "approvedBy": item.approved_by, "rejectionReason": item.rejection_reason,
    }


def _attendance_response(item: HrAttendanceRecord) -> dict:
    late_minutes = max(0, int((item.check_in - datetime.combine(item.attendance_date, time(9))).total_seconds() // 60))
    working_hours = round((item.check_out - item.check_in).total_seconds() / 3600, 2) if item.check_out else 0
    return {
        "id": str(item.id), "employeeId": str(item.employee_id), "employeeCode": f"ARG-EMP-{item.employee_id:04d}",
        "employeeName": item.employee_name, "department": item.department,
        "date": item.attendance_date.isoformat(), "shift": item.shift,
        "checkIn": item.check_in.strftime("%I:%M %p"),
        "checkOut": item.check_out.strftime("%I:%M %p") if item.check_out else "--:--",
        "workingHours": working_hours, "lateMinutes": late_minutes, "overtimeHours": 0,
        "status": "Late" if late_minutes else item.status, "location": item.location, "ipAddress": "",
    }


def _expense_response(item: HrExpenseClaim) -> dict:
    return {
        "id": str(item.id), "claimNo": f"EXP-{item.created_at.year}-{item.id:05d}",
        "employeeId": str(item.employee_id), "employeeName": item.employee_name,
        "department": item.department, "date": item.expense_date.isoformat(),
        "category": item.category, "amount": float(item.amount), "description": item.description,
        "hasReceipt": item.has_receipt, "receiptName": item.receipt_name,
        "status": item.status, "approver": item.approver,
    }


def _travel_response(item: HrTravelRequest) -> dict:
    return {
        "id": str(item.id), "travelNo": f"TRV-{item.created_at.year}-{item.id:05d}",
        "employeeId": str(item.employee_id), "employeeName": item.employee_name,
        "department": item.department, "destination": item.destination,
        "startDate": item.start_date.isoformat(), "endDate": item.end_date.isoformat(),
        "purpose": item.purpose, "estimatedExpense": float(item.estimated_expense),
        "advanceRequested": float(item.advance_requested), "status": item.status,
    }


def _response(item: TaxDeclaration) -> dict:
    return {
        "id": str(item.id), "employeeId": str(item.employee_id), "employeeName": item.employee_name,
        "fiscalYear": item.fiscal_year, "category": item.category,
        "declaredAmount": float(item.declared_amount), "proofDocument": item.proof_document,
        "status": item.status, "verifiedAmount": float(item.verified_amount),
        "verificationNote": item.verification_note,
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


@router.get("/leave-requests")
def list_leave_requests(db: Session = Depends(get_db), user: User = Depends(require_hr_portal_user)):
    query = db.query(HrLeaveRequest)
    if not any(role.name in HR_PORTAL_ROLES for role in user.roles):
        query = query.filter(HrLeaveRequest.employee_id == user.id)
    return [_leave_response(item) for item in query.order_by(HrLeaveRequest.applied_on.desc(), HrLeaveRequest.id.desc()).all()]


@router.post("/leave-requests", status_code=status.HTTP_201_CREATED)
def create_leave_request(
    payload: LeaveRequestCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    reason = payload.reason.strip()
    if not reason:
        raise HTTPException(status_code=422, detail="A reason is required")
    if payload.end_date < payload.start_date:
        raise HTTPException(status_code=422, detail="End date must be on or after the start date")
    total_days = Decimal("0.5") if payload.is_half_day else Decimal((payload.end_date - payload.start_date).days + 1)
    item = HrLeaveRequest(
        employee_id=user.id, employee_name=user.username, department="Unassigned",
        leave_type=payload.leave_type, start_date=payload.start_date, end_date=payload.end_date,
        total_days=total_days, is_half_day=payload.is_half_day, reason=reason,
        status="Pending Approval", applied_on=_local_now(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _leave_response(item)


@router.patch("/leave-requests/{request_id}")
def review_leave_request(
    request_id: int,
    payload: LeaveDecision,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    item = db.get(HrLeaveRequest, request_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Leave request not found")
    if item.employee_id == user.id:
        raise HTTPException(status_code=403, detail="You cannot review your own leave request")
    if item.status != "Pending Approval":
        raise HTTPException(status_code=409, detail="This leave request has already been reviewed")
    if payload.status == "Rejected" and not (payload.reason or "").strip():
        raise HTTPException(status_code=422, detail="A rejection reason is required")
    item.status = payload.status
    item.approved_by = user.username
    item.rejection_reason = (payload.reason or "").strip() or None
    item.reviewed_by = user.id
    item.reviewed_at = _local_now()
    db.commit()
    db.refresh(item)
    return _leave_response(item)


@router.get("/attendance")
def list_attendance(db: Session = Depends(get_db), user: User = Depends(require_hr_portal_user)):
    query = db.query(HrAttendanceRecord)
    if not any(role.name in HR_PORTAL_ROLES for role in user.roles):
        query = query.filter(HrAttendanceRecord.employee_id == user.id)
    return [_attendance_response(item) for item in query.order_by(HrAttendanceRecord.attendance_date.desc(), HrAttendanceRecord.id.desc()).all()]


@router.post("/attendance/check-in", status_code=status.HTTP_201_CREATED)
def check_in(
    payload: AttendanceCheckIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    now = _local_now()
    existing = db.query(HrAttendanceRecord).filter(
        HrAttendanceRecord.employee_id == user.id,
        HrAttendanceRecord.attendance_date == now.date(),
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="You have already checked in today")
    location = payload.location.strip()
    if not location:
        raise HTTPException(status_code=422, detail="Check-in location is required")
    item = HrAttendanceRecord(
        employee_id=user.id, employee_name=user.username, department="Unassigned",
        attendance_date=now.date(), check_in=now, location=location, status="Present",
    )
    db.add(item)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="You have already checked in today") from exc
    db.refresh(item)
    return _attendance_response(item)


@router.post("/attendance/check-out")
def check_out(db: Session = Depends(get_db), user: User = Depends(require_hr_portal_user)):
    now = _local_now()
    item = db.query(HrAttendanceRecord).filter(
        HrAttendanceRecord.employee_id == user.id,
        HrAttendanceRecord.attendance_date == now.date(),
    ).first()
    if item is None:
        raise HTTPException(status_code=409, detail="Check in before checking out")
    if item.check_out is not None:
        raise HTTPException(status_code=409, detail="You have already checked out today")
    item.check_out = now
    db.commit()
    db.refresh(item)
    return _attendance_response(item)


@router.get("/expense-claims")
def list_expense_claims(db: Session = Depends(get_db), user: User = Depends(require_hr_portal_user)):
    query = db.query(HrExpenseClaim)
    if not any(role.name in HR_PORTAL_ROLES for role in user.roles):
        query = query.filter(HrExpenseClaim.employee_id == user.id)
    return [_expense_response(item) for item in query.order_by(HrExpenseClaim.created_at.desc(), HrExpenseClaim.id.desc()).all()]


@router.post("/expense-claims", status_code=status.HTTP_201_CREATED)
def create_expense_claim(
    payload: ExpenseClaimCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    description = payload.description.strip()
    if not description:
        raise HTTPException(status_code=422, detail="An expense description is required")
    item = HrExpenseClaim(
        employee_id=user.id, employee_name=user.username, department="Unassigned",
        expense_date=payload.expense_date, category=payload.category, amount=payload.amount,
        description=description, has_receipt=payload.has_receipt, receipt_name=payload.receipt_name,
        status="Submitted",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _expense_response(item)


@router.patch("/expense-claims/{claim_id}")
def review_expense_claim(
    claim_id: int,
    payload: LeaveDecision,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    item = db.get(HrExpenseClaim, claim_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Expense claim not found")
    if item.employee_id == user.id:
        raise HTTPException(status_code=403, detail="You cannot review your own expense claim")
    if item.status != "Submitted":
        raise HTTPException(status_code=409, detail="This expense claim has already been reviewed")
    item.status = payload.status
    item.approver = user.username
    db.commit()
    db.refresh(item)
    return _expense_response(item)


@router.get("/travel-requests")
def list_travel_requests(db: Session = Depends(get_db), user: User = Depends(require_hr_portal_user)):
    query = db.query(HrTravelRequest)
    if not any(role.name in HR_PORTAL_ROLES for role in user.roles):
        query = query.filter(HrTravelRequest.employee_id == user.id)
    return [_travel_response(item) for item in query.order_by(HrTravelRequest.created_at.desc(), HrTravelRequest.id.desc()).all()]


@router.post("/travel-requests", status_code=status.HTTP_201_CREATED)
def create_travel_request(
    payload: TravelRequestCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    destination, purpose = payload.destination.strip(), payload.purpose.strip()
    if not destination or not purpose:
        raise HTTPException(status_code=422, detail="Destination and purpose are required")
    if payload.end_date < payload.start_date:
        raise HTTPException(status_code=422, detail="End date must be on or after the start date")
    item = HrTravelRequest(
        employee_id=user.id, employee_name=user.username, department="Unassigned",
        destination=destination, start_date=payload.start_date, end_date=payload.end_date,
        purpose=purpose, estimated_expense=payload.estimated_expense,
        advance_requested=payload.advance_requested, status="Pending Approval",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _travel_response(item)


@router.patch("/travel-requests/{request_id}")
def review_travel_request(
    request_id: int,
    payload: LeaveDecision,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    item = db.get(HrTravelRequest, request_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Travel request not found")
    if item.employee_id == user.id:
        raise HTTPException(status_code=403, detail="You cannot review your own travel request")
    if item.status != "Pending Approval":
        raise HTTPException(status_code=409, detail="This travel request has already been reviewed")
    item.status = payload.status
    item.reviewed_by = user.username
    db.commit()
    db.refresh(item)
    return _travel_response(item)


@router.get("/helpdesk/tickets")
def list_helpdesk_tickets(db: Session = Depends(get_db), user: User = Depends(require_hr_portal_user)):
    query = db.query(HrHelpdeskTicket)
    if not any(role.name in HR_PORTAL_ROLES for role in user.roles):
        query = query.filter(HrHelpdeskTicket.employee_id == user.id)
    return [_ticket_response(item) for item in query.order_by(HrHelpdeskTicket.created_at.desc(), HrHelpdeskTicket.id.desc()).all()]


@router.patch("/helpdesk/tickets/{ticket_id}")
def update_helpdesk_ticket(
    ticket_id: int,
    payload: HelpdeskTicketUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    item = db.get(HrHelpdeskTicket, ticket_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Helpdesk ticket not found")
    note = (payload.resolution_note or "").strip()
    if payload.status == "Resolved" and not note:
        raise HTTPException(status_code=422, detail="Add a response before resolving this ticket")
    item.status = payload.status
    item.resolution_note = note or None
    db.commit()
    db.refresh(item)
    return _ticket_response(item)


@router.get("/portal-data/{module}")
def get_portal_data(
    module: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_data_manager),
):
    if module not in PORTAL_SNAPSHOT_MODULES:
        raise HTTPException(status_code=404, detail="HR portal data module not found")
    snapshot = db.query(HrPortalSnapshot).filter(HrPortalSnapshot.module == module).first()
    return {"payload": snapshot.payload if snapshot else None}


@router.put("/portal-data/{module}")
def save_portal_data(
    module: str,
    payload: PortalSnapshotPayload,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_data_manager),
):
    if module not in PORTAL_SNAPSHOT_MODULES:
        raise HTTPException(status_code=404, detail="HR portal data module not found")
    snapshot = db.query(HrPortalSnapshot).filter(HrPortalSnapshot.module == module).first()
    if snapshot is None:
        snapshot = HrPortalSnapshot(module=module, payload=payload.payload, updated_by=user.id)
        db.add(snapshot)
    else:
        snapshot.payload = payload.payload
        snapshot.updated_by = user.id
    db.commit()
    return snapshot.payload


@router.post("/helpdesk/tickets", status_code=status.HTTP_201_CREATED)
def create_helpdesk_ticket(
    payload: HelpdeskTicketCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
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
def list_tax_declarations(db: Session = Depends(get_db), user: User = Depends(require_hr_portal_user)):
    query = db.query(TaxDeclaration)
    if not any(role.name in FINANCE_ROLES for role in user.roles):
        query = query.filter(TaxDeclaration.employee_id == user.id)
    return [_response(item) for item in query.order_by(TaxDeclaration.created_at.desc(), TaxDeclaration.id.desc()).all()]


@router.patch("/tax-declarations/{declaration_id}")
def review_tax_declaration(
    declaration_id: int,
    payload: TaxDeclarationDecision,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    item = db.get(TaxDeclaration, declaration_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Tax declaration not found")
    if item.employee_id == user.id:
        raise HTTPException(status_code=403, detail="You cannot review your own tax declaration")
    if item.status != "Pending":
        raise HTTPException(status_code=409, detail="This tax declaration has already been reviewed")
    note = (payload.note or "").strip()
    if payload.status == "Rejected" and not note:
        raise HTTPException(status_code=422, detail="Add a reason before rejecting this tax proof")
    if payload.verified_amount > item.declared_amount:
        raise HTTPException(status_code=422, detail="Verified amount cannot exceed the declared amount")
    item.status = payload.status
    item.verified_amount = payload.verified_amount if payload.status == "Verified" else Decimal("0")
    item.verification_note = note or None
    db.commit()
    db.refresh(item)
    return _response(item)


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
    user: User = Depends(require_hr_portal_user),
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

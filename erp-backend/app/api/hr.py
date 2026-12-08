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
    HrAttendanceRecord, HrCompanyLetter, HrEmployee, HrExpenseClaim, HrGovernanceFormRecord,
    HrHelpdeskTicket, HrLeaveRequest, HrPayrollEntry, HrPayrollPeriod, HrPayrollRun,
    HrPortalSnapshot, HrSalaryAdvance, HrSalaryComponent, HrTravelRequest, TaxDeclaration,
)
from app.models.security import User
from app.security import EMPLOYEE_ROLE_NAMES, require_employee, require_roles
from app.services import file_storage
from app.services.payroll_engine import (
    format_payroll_entry_to_slip,
    generate_monthly_payroll_run,
    get_month_number,
)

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
PORTAL_SNAPSHOT_MODULES = {"employees", "payroll", "appraisals", "jobs", "candidates", "trainings", "policies"}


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
    department: str | None = None


class EmployeeCreateOrUpdate(BaseModel):
    id: str | None = None
    code: str | None = None
    name: str = Field(min_length=1, max_length=120)
    email: str | None = None
    phone: str = ""
    avatar: str = ""
    gender: str = "Male"
    dob: str = ""
    cnic: str = ""
    department: str = Field(min_length=1, max_length=120)
    designation: str = Field(min_length=1, max_length=120)
    joiningDate: str = ""
    status: str = "Active"
    employmentType: str = "Full Time"
    reportsTo: str = ""
    reportingHead: str = ""
    location: str = "Lahore HQ"
    baseSalary: Decimal = Field(default=Decimal("0"), ge=0)
    bankName: str = ""
    iban: str = ""
    bloodGroup: str = ""
    emergencyContact: dict[str, Any] = {}
    assets: list[dict[str, Any]] = []
    onboardingChecklist: list[dict[str, Any]] = []
    exitDetails: dict[str, Any] | None = None


class CompanyLetterCreate(BaseModel):
    letter_type: Literal[
        "Salary Verification Letter",
        "Employment Certificate (Bonafide)",
        "Embassy / Visa No Objection Certificate (NOC)",
        "Experience & Relieving Certificate",
    ]
    recipient: str = Field(min_length=1, max_length=200)
    purpose: str = Field(min_length=1, max_length=500)
    employee_id: int | None = None
    employee_name: str | None = None
    department: str | None = None
    content: str | None = None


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
    payload: Any


class TaxDeclarationDecision(BaseModel):
    status: Literal["Verified", "Rejected"]
    verified_amount: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    note: str | None = Field(default=None, max_length=2000)


class PayrollGenerateRequest(BaseModel):
    month: str = "November"
    year: int = 2026
    department: str | None = None
    company: str = "Al-Rahim Group of Companies"


class SalaryAdvanceRequest(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    purpose: str = Field(min_length=1, max_length=500)
    repayment_months: int = Field(default=5, ge=1, le=24)


class SalaryAdvanceActionRequest(BaseModel):
    action: str = Field(description="Action to take: APPROVE, DISBURSE, REJECT")
    remarks: str | None = None


BASELINE_EMPLOYEES = [
    {
        "code": "ARG-EMP-0101", "name": "Tariq Khan", "email": "tariq.khan@arg.com", "phone": "+92 300 1234567",
        "avatar": "TK", "gender": "Male", "dob": "1992-04-15", "cnic": "35202-4910293-1",
        "department": "Manufacturing", "designation": "Senior Spinning Specialist", "joining_date": "2021-03-15",
        "status": "Active", "employment_type": "Full Time", "reports_to": "Muhammad Usman", "reporting_head": "Muhammad Usman",
        "location": "Lahore HQ", "base_salary": Decimal("145000"), "bank_name": "Meezan Bank Limited",
        "iban": "PK45MEZN0001029384756102", "blood_group": "B+",
        "emergency_contact": {"name": "Rashid Khan", "phone": "+92 321 9876543", "relation": "Brother"},
        "assets": [
            {"id": "ast-1", "code": "AST-IT-0089", "name": "Lenovo ThinkPad E14 Gen 4", "category": "IT Asset", "serialNo": "PF-491204", "issuedDate": "2021-03-20", "condition": "Good"},
            {"id": "ast-2", "code": "AST-ID-1029", "name": "Biometric Access Keycard", "category": "Security", "serialNo": "CRD-8492", "issuedDate": "2021-03-15", "condition": "Active"}
        ],
        "onboarding_checklist": [
            {"id": "ob-1", "task": "CNIC & Educational Degrees Verification", "assignedTo": "HR Compliance", "completed": True, "completedDate": "2021-03-14"},
            {"id": "ob-2", "task": "ERP Account & Company Email Creation", "assignedTo": "IT Systems", "completed": True, "completedDate": "2021-03-15"}
        ],
    },
    {
        "code": "ARG-EMP-0012", "name": "Muhammad Usman", "email": "muhammad.usman@arg.com", "phone": "+92 301 8492011",
        "avatar": "MU", "gender": "Male", "dob": "1984-11-20", "cnic": "35201-1928491-1",
        "department": "Manufacturing", "designation": "Head of Production & Plant Operations", "joining_date": "2018-01-10",
        "status": "Active", "employment_type": "Full Time", "reports_to": "Mian Muhammad", "reporting_head": "Mian Muhammad",
        "location": "Lahore HQ", "base_salary": Decimal("320000"), "bank_name": "Habib Bank Limited (HBL)",
        "iban": "PK36HABB0002938491029384", "blood_group": "O+",
        "emergency_contact": {"name": "Farida Usman", "phone": "+92 333 4920194", "relation": "Spouse"},
        "assets": [], "onboarding_checklist": [],
    },
    {
        "code": "ARG-EMP-0008", "name": "Syed Ali Shah", "email": "ali.shah@arg.com", "phone": "+92 332 5019284",
        "avatar": "AS", "gender": "Male", "dob": "1986-07-25", "cnic": "35202-3948192-5",
        "department": "Admin", "designation": "Senior Administration & Facility Officer", "joining_date": "2019-06-01",
        "status": "Active", "employment_type": "Full Time", "reports_to": "Farhan Zaidi", "reporting_head": "Farhan Zaidi",
        "location": "Lahore HQ", "base_salary": Decimal("185000"), "bank_name": "Bank Alfalah",
        "iban": "PK12ALFH0003948192849102", "blood_group": "A+",
        "emergency_contact": {"name": "Zahra Shah", "phone": "+92 345 8492019", "relation": "Spouse"},
        "assets": [], "onboarding_checklist": [],
    },
    {
        "code": "ARG-EMP-0004", "name": "Farhan Zaidi", "email": "farhan.zaidi@arg.com", "phone": "+92 300 8472910",
        "avatar": "FZ", "gender": "Male", "dob": "1980-02-14", "cnic": "35202-8392019-3",
        "department": "Finance & Accounts", "designation": "Chief Financial Officer (CFO)", "joining_date": "2016-09-01",
        "status": "Active", "employment_type": "Full Time", "reports_to": "Mian Muhammad", "reporting_head": "Mian Muhammad",
        "location": "Lahore HQ", "base_salary": Decimal("450000"), "bank_name": "Standard Chartered Bank",
        "iban": "PK89SCBL0004829102938471", "blood_group": "B+",
        "emergency_contact": {"name": "Nida Zaidi", "phone": "+92 321 8492019", "relation": "Spouse"},
        "assets": [], "onboarding_checklist": [],
    },
    {
        "code": "ARG-EMP-0018", "name": "Bilal Ahmed", "email": "bilal.ahmed@arg.com", "phone": "+92 321 4820194",
        "avatar": "BA", "gender": "Male", "dob": "1988-09-30", "cnic": "35201-8492019-7",
        "department": "Buying & Procurement", "designation": "Procurement & Sourcing Director", "joining_date": "2020-02-01",
        "status": "Active", "employment_type": "Full Time", "reports_to": "Farhan Zaidi", "reporting_head": "Farhan Zaidi",
        "location": "Lahore HQ", "base_salary": Decimal("240000"), "bank_name": "Faysal Bank",
        "iban": "PK29FAYS0003948192039481", "blood_group": "AB+",
        "emergency_contact": {"name": "Ahmed Din", "phone": "+92 300 4820192", "relation": "Father"},
        "assets": [], "onboarding_checklist": [],
    },
    {
        "code": "ARG-EMP-0022", "name": "Amina Sheikh", "email": "amina.sheikh@arg.com", "phone": "+92 334 9102938",
        "avatar": "AS", "gender": "Female", "dob": "1993-12-05", "cnic": "35202-9182736-4",
        "department": "HR & Admin", "designation": "HR Operations & Talent Specialist", "joining_date": "2021-08-15",
        "status": "Active", "employment_type": "Full Time", "reports_to": "Syed Ali Shah", "reporting_head": "Syed Ali Shah",
        "location": "Lahore HQ", "base_salary": Decimal("135000"), "bank_name": "United Bank Limited (UBL)",
        "iban": "PK55UBLB0002938471928374", "blood_group": "O-",
        "emergency_contact": {"name": "Sadia Sheikh", "phone": "+92 312 9482019", "relation": "Sister"},
        "assets": [], "onboarding_checklist": [],
    },
    {
        "code": "ARG-EMP-0031", "name": "Hamid Raza", "email": "hamid.raza@arg.com", "phone": "+92 313 4920194",
        "avatar": "HR", "gender": "Male", "dob": "1990-03-18", "cnic": "35201-9284719-1",
        "department": "Warehouse & Store", "designation": "Warehouse & General Store In-Charge", "joining_date": "2019-11-01",
        "status": "Active", "employment_type": "Full Time", "reports_to": "Syed Ali Shah", "reporting_head": "Syed Ali Shah",
        "location": "Lahore HQ", "base_salary": Decimal("110000"), "bank_name": "Allied Bank Limited (ABL)",
        "iban": "PK19ABPA0004928192039481", "blood_group": "A-",
        "emergency_contact": {"name": "Qasim Raza", "phone": "+92 322 8492019", "relation": "Brother"},
        "assets": [], "onboarding_checklist": [],
    },
    {
        "code": "ARG-EMP-0001", "name": "Mian Muhammad", "email": "mian.muhammad@arg.com", "phone": "+92 300 0000001",
        "avatar": "MM", "gender": "Male", "dob": "1965-01-01", "cnic": "35202-0000001-1",
        "department": "Executive Office", "designation": "Group Chief Executive Officer (CEO)", "joining_date": "2010-01-01",
        "status": "Active", "employment_type": "Full Time", "reports_to": "Board of Directors", "reporting_head": "Board of Directors",
        "location": "Lahore HQ", "base_salary": Decimal("850000"), "bank_name": "Meezan Bank Limited",
        "iban": "PK45MEZN0000000000000001", "blood_group": "O+",
        "emergency_contact": {"name": "Salma Muhammad", "phone": "+92 300 0000002", "relation": "Spouse"},
        "assets": [], "onboarding_checklist": [],
    },
]

DEMO_USERNAME_MAP = {
    "employee": ("Tariq Khan", "Manufacturing", "Senior Spinning Specialist"),
    "dept_head": ("Muhammad Usman", "Manufacturing", "Head of Production & Plant Operations"),
    "hr_officer": ("Amina Sheikh", "HR & Admin", "HR Operations & Talent Specialist"),
    "admin_officer": ("Syed Ali Shah", "Admin", "Senior Administration & Facility Officer"),
    "procurement": ("Bilal Ahmed", "Buying & Procurement", "Procurement & Sourcing Director"),
    "cfo": ("Farhan Zaidi", "Finance & Accounts", "Chief Financial Officer (CFO)"),
    "ceo": ("Mian Muhammad", "Executive Office", "Group Chief Executive Officer (CEO)"),
    "stock_keeper": ("Hamid Raza", "Warehouse & Store", "Warehouse & General Store In-Charge"),
    "khizra": ("Khizra", "Executive Management", "ERP Super Administrator"),
}


def _resolve_employee_context(user: User, db: Session, fallback_dept: str = "Unassigned") -> tuple[str, str]:
    emp = db.query(HrEmployee).filter(
        (HrEmployee.user_id == user.id) |
        (HrEmployee.email == user.username) |
        (HrEmployee.name.ilike(user.username))
    ).first()
    if emp:
        return emp.name, emp.department

    uname = (user.username or "").lower().strip()
    if uname in DEMO_USERNAME_MAP:
        mapped_name, mapped_dept, _ = DEMO_USERNAME_MAP[uname]
        return mapped_name, mapped_dept

    dept = fallback_dept if fallback_dept and fallback_dept != "Unassigned" else "General"
    return user.username, dept


def _employee_response(item: HrEmployee) -> dict:
    return {
        "id": f"emp-{item.id:03d}",
        "dbId": item.id,
        "code": item.employee_code,
        "name": item.name,
        "email": item.email,
        "phone": item.phone,
        "avatar": item.avatar or "".join([p[0] for p in item.name.split() if p])[:2].upper(),
        "gender": item.gender,
        "dob": item.dob,
        "cnic": item.cnic,
        "department": item.department,
        "designation": item.designation,
        "joiningDate": item.joining_date,
        "status": item.status,
        "employmentType": item.employment_type,
        "reportsTo": item.reports_to,
        "reportingHead": item.reporting_head or item.reports_to,
        "location": item.location,
        "baseSalary": float(item.base_salary),
        "bankName": item.bank_name,
        "iban": item.iban,
        "bloodGroup": item.blood_group,
        "emergencyContact": item.emergency_contact or {},
        "assets": item.assets or [],
        "onboardingChecklist": item.onboarding_checklist or [],
        "exitDetails": item.exit_details,
    }


def _letter_response(item: HrCompanyLetter) -> dict:
    return {
        "id": str(item.id),
        "letterRef": item.letter_ref,
        "employeeId": str(item.employee_id),
        "employeeName": item.employee_name,
        "department": item.department,
        "letterType": item.letter_type,
        "recipient": item.recipient,
        "purpose": item.purpose,
        "content": item.content,
        "signatoryName": item.signatory_name,
        "signatoryTitle": item.signatory_title,
        "status": item.status,
        "issuedAt": item.issued_at.isoformat(),
    }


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
    emp_name, emp_dept = _resolve_employee_context(user, db, payload.department or "Unassigned")
    item = HrLeaveRequest(
        employee_id=user.id, employee_name=emp_name, department=emp_dept,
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
        if existing.check_out is None:
            raise HTTPException(status_code=409, detail="You have already checked in today")
        location = payload.location.strip()
        if not location:
            raise HTTPException(status_code=422, detail="Check-in location is required")
        existing.check_in = now
        existing.check_out = None
        existing.location = location
        existing.status = "Present"
        db.commit()
        db.refresh(existing)
        return _attendance_response(existing)
    location = payload.location.strip()
    if not location:
        raise HTTPException(status_code=422, detail="Check-in location is required")
    emp_name, emp_dept = _resolve_employee_context(user, db)
    item = HrAttendanceRecord(
        employee_id=user.id, employee_name=emp_name, department=emp_dept,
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
    emp_name, emp_dept = _resolve_employee_context(user, db)
    item = HrExpenseClaim(
        employee_id=user.id, employee_name=emp_name, department=emp_dept,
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
    emp_name, emp_dept = _resolve_employee_context(user, db)
    item = HrTravelRequest(
        employee_id=user.id, employee_name=emp_name, department=emp_dept,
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


def _seed_employees_if_empty(db: Session) -> None:
    count = db.query(HrEmployee).count()
    if count == 0:
        for b in BASELINE_EMPLOYEES:
            u = db.query(User).filter(
                (User.email.ilike(b["email"])) |
                (User.username.ilike(b["name"]))
            ).first()
            if not u and b["name"] == "Tariq Khan":
                u = db.query(User).filter(User.username == "employee").first()
            elif not u and b["name"] == "Muhammad Usman":
                u = db.query(User).filter(User.username == "dept_head").first()
            elif not u and b["name"] == "Amina Sheikh":
                u = db.query(User).filter(User.username == "hr_officer").first()

            emp = HrEmployee(
                employee_code=b["code"],
                name=b["name"],
                email=b["email"],
                phone=b["phone"],
                avatar=b["avatar"],
                gender=b["gender"],
                dob=b["dob"],
                cnic=b["cnic"],
                department=b["department"],
                designation=b["designation"],
                joining_date=b["joining_date"],
                status=b["status"],
                employment_type=b["employment_type"],
                reports_to=b["reports_to"],
                reporting_head=b["reporting_head"],
                location=b["location"],
                base_salary=b["base_salary"],
                bank_name=b["bank_name"],
                iban=b["iban"],
                blood_group=b["blood_group"],
                emergency_contact=b["emergency_contact"],
                assets=b["assets"],
                onboarding_checklist=b["onboarding_checklist"],
                user_id=u.id if u else None,
            )
            db.add(emp)
        db.commit()
    else:
        # Backfill user_id if missing for demo employee
        emp_tariq = db.query(HrEmployee).filter(HrEmployee.name.ilike("Tariq Khan")).first()
        if emp_tariq and emp_tariq.user_id is None:
            u = db.query(User).filter(User.username == "employee").first()
            if u:
                emp_tariq.user_id = u.id
                db.commit()


@router.get("/portal-data/{module}")
def get_portal_data(
    module: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_data_manager),
):
    if module not in PORTAL_SNAPSHOT_MODULES:
        raise HTTPException(status_code=404, detail="HR portal data module not found")
    if module == "employees":
        _seed_employees_if_empty(db)
        items = db.query(HrEmployee).order_by(HrEmployee.id.asc()).all()
        return {"payload": [_employee_response(item) for item in items]}
    if module == "payroll":
        entries = db.query(HrPayrollEntry).order_by(HrPayrollEntry.year.desc(), HrPayrollEntry.id.desc()).all()
        if entries:
            return {"payload": [format_payroll_entry_to_slip(e) for e in entries]}
        snapshot = db.query(HrPortalSnapshot).filter(HrPortalSnapshot.module == module).first()
        return {"payload": snapshot.payload if snapshot else None}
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

    if module == "employees" and isinstance(payload.payload, list):
        for raw in payload.payload:
            if isinstance(raw, dict) and raw.get("name"):
                code = raw.get("code") or ""
                existing = db.query(HrEmployee).filter(HrEmployee.employee_code == code).first() if code else None
                if not existing:
                    existing = db.query(HrEmployee).filter(HrEmployee.name.ilike(raw.get("name"))).first()
                if not existing:
                    new_code = code or f"ARG-EMP-{(db.query(HrEmployee).count() + 101):04d}"
                    created = HrEmployee(
                        employee_code=new_code,
                        name=raw.get("name", "").strip(),
                        email=raw.get("email", "").strip() or f"{raw.get('name', '').lower().replace(' ', '.')}@arg.com",
                        phone=raw.get("phone", ""),
                        avatar=raw.get("avatar", ""),
                        gender=raw.get("gender", "Male"),
                        dob=raw.get("dob", ""),
                        cnic=raw.get("cnic", ""),
                        department=raw.get("department", "Manufacturing"),
                        designation=raw.get("designation", "Staff"),
                        joining_date=raw.get("joiningDate", _local_now().date().isoformat()),
                        status=raw.get("status", "Active"),
                        employment_type=raw.get("employmentType", "Full Time"),
                        reports_to=raw.get("reportsTo", ""),
                        reporting_head=raw.get("reportingHead", raw.get("reportsTo", "")),
                        location=raw.get("location", "Lahore HQ"),
                        base_salary=Decimal(str(raw.get("baseSalary", 0))),
                        bank_name=raw.get("bankName", ""),
                        iban=raw.get("iban", ""),
                        blood_group=raw.get("bloodGroup", ""),
                        emergency_contact=raw.get("emergencyContact", {}),
                        assets=raw.get("assets", []),
                        onboarding_checklist=raw.get("onboardingChecklist", []),
                    )
                    db.add(created)
        db.commit()

    return snapshot.payload


@router.get("/employees")
def list_employees(
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    _seed_employees_if_empty(db)
    items = db.query(HrEmployee).order_by(HrEmployee.id.asc()).all()
    return [_employee_response(item) for item in items]


@router.post("/employees", status_code=status.HTTP_201_CREATED)
def create_or_update_employee(
    payload: EmployeeCreateOrUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    _seed_employees_if_empty(db)
    existing = None
    if payload.code:
        existing = db.query(HrEmployee).filter(HrEmployee.employee_code == payload.code.strip()).first()
    if not existing and payload.name:
        existing = db.query(HrEmployee).filter(HrEmployee.name.ilike(payload.name.strip())).first()

    code = payload.code.strip() if payload.code else f"ARG-EMP-{(db.query(HrEmployee).count() + 101):04d}"
    email = payload.email.strip() if payload.email else f"{payload.name.lower().replace(' ', '.')}@arg.com"
    avatar = payload.avatar.strip() if payload.avatar else "".join([p[0] for p in payload.name.split() if p])[:2].upper()

    if existing:
        existing.name = payload.name.strip()
        existing.email = email
        existing.phone = payload.phone.strip()
        existing.avatar = avatar
        existing.gender = payload.gender
        existing.dob = payload.dob
        existing.cnic = payload.cnic.strip()
        existing.department = payload.department.strip()
        existing.designation = payload.designation.strip()
        if payload.joiningDate:
            existing.joining_date = payload.joiningDate
        existing.status = payload.status
        existing.employment_type = payload.employmentType
        existing.reports_to = payload.reportsTo.strip()
        existing.reporting_head = payload.reportingHead.strip() or payload.reportsTo.strip()
        existing.location = payload.location
        existing.base_salary = payload.baseSalary
        existing.bank_name = payload.bankName.strip()
        existing.iban = payload.iban.strip()
        existing.blood_group = payload.bloodGroup
        if payload.emergencyContact:
            existing.emergency_contact = payload.emergencyContact
        if payload.assets:
            existing.assets = payload.assets
        if payload.onboardingChecklist:
            existing.onboarding_checklist = payload.onboardingChecklist
        if payload.exitDetails is not None:
            existing.exit_details = payload.exitDetails
        emp = existing
        action = "UPDATE_EMPLOYEE"
    else:
        emp = HrEmployee(
            employee_code=code,
            name=payload.name.strip(),
            email=email,
            phone=payload.phone.strip(),
            avatar=avatar,
            gender=payload.gender,
            dob=payload.dob,
            cnic=payload.cnic.strip(),
            department=payload.department.strip(),
            designation=payload.designation.strip(),
            joining_date=payload.joiningDate or _local_now().date().isoformat(),
            status=payload.status,
            employment_type=payload.employmentType,
            reports_to=payload.reportsTo.strip(),
            reporting_head=payload.reportingHead.strip() or payload.reportsTo.strip(),
            location=payload.location,
            base_salary=payload.baseSalary,
            bank_name=payload.bankName.strip(),
            iban=payload.iban.strip(),
            blood_group=payload.bloodGroup,
            emergency_contact=payload.emergencyContact or {},
            assets=payload.assets or [],
            onboarding_checklist=payload.onboardingChecklist or [],
            exit_details=payload.exitDetails,
        )
        db.add(emp)
        action = "CREATE_EMPLOYEE"

    db.flush()
    db.add(AuditLog(
        user_id=user.id,
        action=action,
        entity_type="HrEmployee",
        entity_id=str(emp.id),
        new_values={
            "code": emp.employee_code,
            "name": emp.name,
            "department": emp.department,
            "designation": emp.designation,
        },
    ))
    db.commit()
    db.refresh(emp)

    try:
        all_emps = [_employee_response(e) for e in db.query(HrEmployee).order_by(HrEmployee.id.asc()).all()]
        snap = db.query(HrPortalSnapshot).filter(HrPortalSnapshot.module == "employees").first()
        if snap is None:
            snap = HrPortalSnapshot(module="employees", payload=all_emps, updated_by=user.id)
            db.add(snap)
        else:
            snap.payload = all_emps
            snap.updated_by = user.id
        db.commit()
    except Exception:
        pass

    return _employee_response(emp)


@router.get("/letters")
def list_company_letters(
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user)
):
    query = db.query(HrCompanyLetter)
    if not any(role.name in HR_PORTAL_ROLES for role in user.roles):
        query = query.filter(HrCompanyLetter.employee_id == user.id)
    return [_letter_response(item) for item in query.order_by(HrCompanyLetter.issued_at.desc(), HrCompanyLetter.id.desc()).all()]


@router.post("/letters", status_code=status.HTTP_201_CREATED)
def create_company_letter(
    payload: CompanyLetterCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    target_emp_id = payload.employee_id if (payload.employee_id and any(role.name in HR_PORTAL_ROLES for role in user.roles)) else user.id
    target_user = db.get(User, target_emp_id) or user
    emp_name, emp_dept = _resolve_employee_context(target_user, db, payload.department or "Unassigned")
    if payload.employee_name:
        emp_name = payload.employee_name
    if payload.department:
        emp_dept = payload.department

    recipient = payload.recipient.strip()
    purpose = payload.purpose.strip()
    if not recipient or not purpose:
        raise HTTPException(status_code=422, detail="Letter recipient and purpose are required")

    item = HrCompanyLetter(
        letter_ref="PENDING",
        employee_id=target_emp_id,
        employee_name=emp_name,
        department=emp_dept,
        letter_type=payload.letter_type,
        recipient=recipient,
        purpose=purpose,
        content=payload.content,
        signatory_name="Syed Ali Shah",
        signatory_title="Senior Administration & HR Officer",
        status="Issued",
        issued_at=_local_now(),
    )
    db.add(item)
    db.flush()
    item.letter_ref = f"ARG-HR-{item.issued_at.year}-{item.id:04d}"
    db.add(AuditLog(
        user_id=user.id,
        action="ISSUE_LETTER",
        entity_type="HrCompanyLetter",
        entity_id=str(item.id),
        new_values={
            "letter_ref": item.letter_ref,
            "letter_type": item.letter_type,
            "employee": emp_name,
            "recipient": recipient,
        },
    ))
    db.commit()
    db.refresh(item)
    return _letter_response(item)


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
    emp_name, emp_dept = _resolve_employee_context(user, db)
    item = HrHelpdeskTicket(
        ticket_no="PENDING", employee_id=user.id, employee_name=emp_name,
        department=emp_dept, category=payload.category, subject=subject, description=description, priority=payload.priority,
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


def _default_company_policy() -> dict[str, Any]:
    return {
        "docNumber": "002",
        "docCode": "HR Policy Doc. No.: 002",
        "title": "ARG INTERNS & MENTEES – OFFICE CONDUCT & PROFESSIONAL RESPONSIBILITY POLICY",
        "company": "Al-Rahim Group of Companies (ARG)",
        "issuedBy": "HR Department, Al-Rahim Group of Companies",
        "applicableTo": "All interns, mentees, trainees, mentors, and relevant supervisors engaged in ARG's internship and mentorship programmes.",
        "effectiveDate": "01 July 2026",
        "reviewDate": "30 June 2027",
        "version": "2.0",
        "status": "Active & Approved",
        "purpose": "ARG is committed to maintaining a disciplined, respectful, and productive working environment. This policy establishes the standards of conduct, behaviour, and accountability expected of all covered individuals within ARG office premises. Its purpose is to prevent misconduct and protect the productivity, professional relationships, workplace environment, and reputation of the Group.",
        "coreRules": [
            {
                "id": 1,
                "title": "Discipline and Conduct",
                "description": "Maintain professional behaviour at all times. Conduct that causes unnecessary disturbance, reduces team productivity, or damages working relationships is prohibited."
            },
            {
                "id": 2,
                "title": "Gossip and Internal Conflict",
                "description": "Spreading rumours, engaging in office politics, scheming, propaganda, forming negative discussion groups, provoking disagreements, or influencing others against colleagues, mentees, mentors, or supervisors is strictly prohibited."
            },
            {
                "id": 3,
                "title": "Respect and Hierarchy",
                "description": "Treat colleagues, mentors, supervisors, and management with courtesy and respect. Observe the organisational hierarchy and follow the established reporting structure."
            },
            {
                "id": 4,
                "title": "Duties and Instructions",
                "description": "Comply with authorised instructions, assigned duties, deadlines, and mentorship guidance. Complete responsibilities within the given timeframes and maintain accountability for assigned work."
            },
            {
                "id": 5,
                "title": "Attendance",
                "description": "Observe punctuality and approved leave procedures. Manage breaks responsibly and avoid unnecessary gatherings during working hours."
            },
            {
                "id": 6,
                "title": "Working Hours",
                "description": "Official working hours are from 10:00 AM to 07:00 PM. All covered individuals are expected to observe the prescribed working schedule."
            },
            {
                "id": 7,
                "title": "Dress Code",
                "description": "Wear neat, clean, and professional attire appropriate to a corporate office environment at all times."
            },
            {
                "id": 8,
                "title": "Use of Resources",
                "description": "Use smartphones, social media, computers, the internet, and company equipment responsibly and for authorised purposes only."
            },
            {
                "id": 9,
                "title": "Appearance and Workspace",
                "description": "Maintain a professional appearance, personal hygiene, and a clean, orderly workstation. Keep noise to an appropriate level in shared spaces."
            },
            {
                "id": 10,
                "title": "Confidentiality and Company Property",
                "description": "Do not disclose company information, client data, internal discussions, or intellectual property without authorisation. All company property, documents, equipment, and access credentials must be returned upon completion or termination of the engagement."
            },
            {
                "id": 11,
                "title": "Recording, Visitors, and Representation",
                "description": "Photography, video or audio recording, visitors, and any external representation of ARG require prior approval."
            },
            {
                "id": 12,
                "title": "Complaints and Concerns",
                "description": "Raise genuine concerns or disagreements only through official HR channels, not through informal groups or public forums."
            },
            {
                "id": 13,
                "title": "Anti-Harassment & Anti-Discrimination",
                "description": "Harassment, bullying, and discrimination are strictly prohibited. Concerns may be reported confidentially to HR through the designated HR Complaint Portal, as outlined in Section 4 of this policy."
            }
        ],
        "additionalResponsibilities": {
            "mentors": "Shall maintain professional boundaries, provide appropriate supervision and guidance, monitor conduct, report concerns to HR, and refrain from favouritism, intimidation, or misuse of authority.",
            "interns": "Shall focus on assigned work, follow authorised instructions, maintain professional relationships, and observe all office rules.",
            "hrManagement": "Retain the authority to investigate reported breaches, document incidents, issue disciplinary warnings, review the continuation of any internship or mentorship, and take appropriate disciplinary action in accordance with organisational procedures."
        },
        "evaluation": "Interns will be evaluated based on their daily task completion, assigned responsibilities, overall performance, and achievement of predefined Key Performance Indicators (KPIs). Regular performance monitoring will be conducted by their respective mentors or supervisors to assess progress, productivity, professional conduct, and fulfilment of assigned responsibilities.",
        "zeroTolerance": {
            "statement": "ARG maintains a strict zero-tolerance policy towards discrimination, bullying, harassment, or any form of inappropriate conduct. All interns, mentees, mentors, employees, and other covered individuals must maintain a respectful and professional working environment.",
            "prohibitions": [
                "Unwelcome verbal, physical, or visual behaviour.",
                "Bullying, intimidation, or threatening behaviour.",
                "Discrimination based on personal characteristics or background.",
                "Any conduct that creates a hostile, offensive, or uncomfortable working environment."
            ],
            "confidentialReporting": "Any individual experiencing or witnessing such behaviour must report the concern directly and confidentially to the HR Department through the designated HR Complaint Portal. All complaints will be handled discreetly and reviewed appropriately by the HR Department."
        },
        "disciplinaryMeasures": {
            "statement": "Any individual who violates this policy, engages in misconduct, disregards organisational instructions, or compromises ARG's professional working environment shall be subject to disciplinary review and appropriate action.",
            "actions": [
                "Formal warnings.",
                "Suspension.",
                "Termination of internship or mentorship engagement.",
                "Withholding of internship completion certification, where applicable."
            ],
            "approvalNote": "Such actions shall be subject to management approval and applicable organisational procedures. Serious misconduct, including harassment, breach of confidentiality, or deliberate harm to company interests, shall be addressed with corresponding severity, always following due process."
        },
        "programmeDuration": {
            "mentorship": "Eight (08) weeks",
            "internship": "Three (03) months",
            "commencement": "Both programme durations shall commence from the respective participant's official date of joining."
        },
        "rightOfTermination": "ARG reserves the right to terminate or discontinue the engagement of any mentee or intern before the completion of the stated programme period if the individual fails to meet the Company's expectations or violates organisational policies. This includes, but is not limited to, disciplinary breaches, non-compliance with work requirements, or any conduct prejudicial to the interests of the Group.",
        "cctvSurveillance": "For safety, security, and asset protection purposes, office premises are under continuous CCTV surveillance. Covered individuals are required to cooperate with all office security protocols and procedures.",
        "contactInfo": {
            "department": "HR Department, Al-Rahim Group of Companies (ARG)",
            "email": "hr@alrahimgroup.com",
            "complaintPortal": "Accessible via Employee Self-Service / HR Portal",
            "headOffice": "Al-Rahim Tower, Lahore, Pakistan"
        }
    }


@router.get("/policies")
def get_company_policies(
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    snapshot = db.query(HrPortalSnapshot).filter(HrPortalSnapshot.module == "policies").first()
    if snapshot and snapshot.payload:
        return {"policy": snapshot.payload}
    return {"policy": _default_company_policy()}


@router.put("/policies")
def update_company_policy(
    payload: dict[str, Any],
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    snapshot = db.query(HrPortalSnapshot).filter(HrPortalSnapshot.module == "policies").first()
    if snapshot is None:
        snapshot = HrPortalSnapshot(module="policies", payload=payload, updated_by=user.id)
        db.add(snapshot)
    else:
        snapshot.payload = payload
        snapshot.updated_by = user.id
    db.commit()
    db.refresh(snapshot)
    return {"ok": True, "policy": snapshot.payload}


# ==============================================================================
# PAYROLL ENGINE & SALARY MANAGEMENT ENDPOINTS
# ==============================================================================

@router.get("/payroll/dashboard")
def get_payroll_dashboard(
    month: str | None = Query(None),
    year: int | None = Query(None),
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    target_year = year or datetime.utcnow().year
    target_month = month or datetime.utcnow().strftime("%B")

    _seed_employees_if_empty(db)
    count = db.query(HrPayrollEntry).filter(
        HrPayrollEntry.month == target_month,
        HrPayrollEntry.year == target_year,
    ).count()

    if count == 0:
        generate_monthly_payroll_run(db, user, target_month, target_year)

    entries = db.query(HrPayrollEntry).filter(
        HrPayrollEntry.month == target_month,
        HrPayrollEntry.year == target_year,
    ).all()

    total_net = sum([e.net_salary for e in entries]) if entries else Decimal("0")
    total_tax = sum([e.income_tax for e in entries]) if entries else Decimal("0")
    total_gross = sum([e.gross_salary for e in entries]) if entries else Decimal("0")
    total_pf = sum([e.provident_fund for e in entries]) if entries else Decimal("0")

    run = db.query(HrPayrollRun).filter(
        HrPayrollRun.period_id.in_(
            db.query(HrPayrollPeriod.id).filter(
                HrPayrollPeriod.month == target_month,
                HrPayrollPeriod.year == target_year,
            )
        )
    ).first()

    return {
        "period": f"{target_month} {target_year}",
        "totalEmployees": len(entries),
        "totalGross": float(total_gross),
        "totalNetOutflow": float(total_net),
        "totalTaxWithheld": float(total_tax),
        "totalProvidentFund": float(total_pf),
        "runStatus": run.status if run else "Generated",
        "runId": run.id if run else None,
        "disbursementDate": "1st of Every Month",
    }


@router.get("/payroll/slips")
def list_salary_slips(
    month: str | None = Query(None),
    year: int | None = Query(None),
    department: str | None = Query(None),
    status_filter: str | None = Query(None, alias="status"),
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    _seed_employees_if_empty(db)
    target_year = year or datetime.utcnow().year
    target_month = month or datetime.utcnow().strftime("%B")

    if db.query(HrPayrollEntry).count() == 0:
        generate_monthly_payroll_run(db, user, target_month, target_year)

    query = db.query(HrPayrollEntry)

    is_hr = any(role.name in HR_PORTAL_ROLES for role in user.roles)
    if not is_hr:
        emp = db.query(HrEmployee).filter(
            (HrEmployee.user_id == user.id) | (HrEmployee.name.ilike(user.username))
        ).first()
        if emp:
            query = query.filter(HrPayrollEntry.employee_id == emp.id)
        else:
            query = query.filter(HrPayrollEntry.employee_name.ilike(user.username))

    if month and month != "All":
        query = query.filter(HrPayrollEntry.month.ilike(month.strip()))
    if year:
        query = query.filter(HrPayrollEntry.year == year)
    if department and department != "All":
        query = query.filter(HrPayrollEntry.department == department)
    if status_filter and status_filter != "All":
        query = query.filter(HrPayrollEntry.status == status_filter)

    items = query.order_by(HrPayrollEntry.year.desc(), HrPayrollEntry.id.desc()).all()
    return [format_payroll_entry_to_slip(item) for item in items]


@router.post("/payroll/generate")
def execute_payroll_generation(
    payload: PayrollGenerateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    _seed_employees_if_empty(db)
    result = generate_monthly_payroll_run(
        db=db,
        user=user,
        month_name=payload.month,
        year=payload.year,
        department=payload.department,
        company=payload.company,
    )
    if not result.get("ok"):
        raise HTTPException(status_code=400, detail=result.get("message", "Payroll calculation failed"))

    db.add(AuditLog(
        user_id=user.id,
        action="GENERATE_PAYROLL",
        entity_type="HrPayrollRun",
        entity_id=str(result.get("run_id", "")),
        new_values={
            "period": result.get("period"),
            "employees": result.get("total_employees"),
            "total_net": result.get("total_net"),
        },
    ))
    db.commit()
    return result


@router.post("/payroll/runs/{run_id}/approve")
def approve_payroll_run(
    run_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    run = db.get(HrPayrollRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Payroll run not found")
    if run.status in ("Approved", "Paid"):
        raise HTTPException(status_code=409, detail=f"Payroll run is already {run.status}")

    run.status = "Approved"
    run.approved_by = user.username
    run.approved_at = datetime.utcnow()

    db.query(HrPayrollEntry).filter(HrPayrollEntry.payroll_run_id == run.id).update({"status": "Approved"})
    if run.period_id:
        period = db.get(HrPayrollPeriod, run.period_id)
        if period:
            period.status = "Approved"

    all_db_entries = db.query(HrPayrollEntry).order_by(HrPayrollEntry.year.desc(), HrPayrollEntry.id.desc()).all()
    snap = db.query(HrPortalSnapshot).filter(HrPortalSnapshot.module == "payroll").first()
    if snap:
        snap.payload = [format_payroll_entry_to_slip(e) for e in all_db_entries]
        snap.updated_by = user.id

    db.add(AuditLog(
        user_id=user.id,
        action="APPROVE_PAYROLL",
        entity_type="HrPayrollRun",
        entity_id=str(run.id),
        new_values={"status": "Approved", "approved_by": user.username},
    ))
    db.commit()
    db.refresh(run)
    return {"ok": True, "message": f"Payroll run {run.run_number} approved successfully", "status": "Approved"}


@router.post("/payroll/runs/{run_id}/disburse")
def disburse_payroll_run(
    run_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    run = db.get(HrPayrollRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Payroll run not found")
    if run.status != "Approved":
        raise HTTPException(status_code=409, detail="Payroll must be approved before disbursement")

    run.status = "Paid"
    run.paid_at = datetime.utcnow()

    db.query(HrPayrollEntry).filter(HrPayrollEntry.payroll_run_id == run.id).update({"status": "Paid"})
    if run.period_id:
        period = db.get(HrPayrollPeriod, run.period_id)
        if period:
            period.status = "Paid"

    all_db_entries = db.query(HrPayrollEntry).order_by(HrPayrollEntry.year.desc(), HrPayrollEntry.id.desc()).all()
    snap = db.query(HrPortalSnapshot).filter(HrPortalSnapshot.module == "payroll").first()
    if snap:
        snap.payload = [format_payroll_entry_to_slip(e) for e in all_db_entries]
        snap.updated_by = user.id

    db.add(AuditLog(
        user_id=user.id,
        action="DISBURSE_PAYROLL",
        entity_type="HrPayrollRun",
        entity_id=str(run.id),
        new_values={"status": "Paid", "paid_at": datetime.utcnow().isoformat()},
    ))
    db.commit()
    db.refresh(run)
    return {"ok": True, "message": f"Salaries for run {run.run_number} disbursed successfully", "status": "Paid"}


@router.post("/payroll/advance", status_code=status.HTTP_201_CREATED)
def apply_salary_advance(
    payload: SalaryAdvanceRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    _seed_employees_if_empty(db)
    emp = db.query(HrEmployee).filter(
        (HrEmployee.user_id == user.id) |
        (HrEmployee.email == user.username) |
        (HrEmployee.name.ilike(user.username))
    ).first()
    if not emp:
        uname = (user.username or "").lower().strip()
        if uname in DEMO_USERNAME_MAP:
            mapped_name, _, _ = DEMO_USERNAME_MAP[uname]
            emp = db.query(HrEmployee).filter(HrEmployee.name.ilike(mapped_name)).first()
    if not emp:
        emp = db.query(HrEmployee).first()

    emp_id = emp.id if emp else 1
    emp_name = emp.name if emp else (DEMO_USERNAME_MAP.get((user.username or "").lower(), (user.username,))[0])
    dept = emp.department if emp else "Manufacturing"

    months = max(1, payload.repayment_months)
    monthly_ded = round(payload.amount / Decimal(str(months)), 2)

    adv = HrSalaryAdvance(
        employee_id=emp_id,
        employee_name=emp_name,
        amount=payload.amount,
        purpose=payload.purpose,
        repayment_months=months,
        monthly_deduction=monthly_ded,
        remaining_balance=payload.amount,
        status="Pending Approval",
    )
    db.add(adv)
    db.flush()

    ticket_no = f"HD-{datetime.utcnow().year}-ADV-{adv.id:04d}"
    tkt = HrHelpdeskTicket(
        ticket_no=ticket_no,
        employee_id=user.id,
        employee_name=emp_name,
        department=dept,
        category="Payroll & Tax",
        subject=f"Salary Advance Request: PKR {payload.amount:,.2f} ({months}M)",
        description=f"{payload.purpose}\n\nRequested amount: PKR {payload.amount:,.2f}\nRepayment: {months} months @ PKR {monthly_ded:,.2f}/month.\nAdvance Ref: ADV-{adv.id:04d}",
        priority="Medium",
    )
    db.add(tkt)

    db.commit()
    db.refresh(adv)
    return {
        "ok": True,
        "message": "Salary advance submitted for review",
        "advance_id": adv.id,
        "advance": {
            "id": adv.id,
            "advance_no": f"ADV-{adv.id:04d}",
            "employee_id": adv.employee_id,
            "employee_name": adv.employee_name,
            "department": dept,
            "amount": float(adv.amount),
            "purpose": adv.purpose,
            "repayment_months": adv.repayment_months,
            "monthly_deduction": float(adv.monthly_deduction),
            "remaining_balance": float(adv.remaining_balance),
            "status": adv.status,
            "requested_at": adv.requested_at.isoformat() if adv.requested_at else None,
            "approved_by": adv.approved_by,
        }
    }


# ---------------------------------------------------------------------------
# Phase 1 HR Governance Forms (F01, F02, F04-F08, F09, F14, F15, F16, F26)
# ---------------------------------------------------------------------------

class GovernanceFormCreatePayload(BaseModel):
    form_code: str = Field(min_length=3, max_length=30)
    title: str = Field(min_length=2, max_length=200)
    subject_name: str = Field(min_length=1, max_length=150)
    subject_code: str = Field(default="", max_length=60)
    department: str = Field(default="General", max_length=100)
    status: str = Field(default="Submitted", max_length=40)
    payload: dict[str, Any] = Field(default_factory=dict)


class GovernanceFormUpdatePayload(BaseModel):
    status: str | None = Field(default=None, max_length=40)
    payload: dict[str, Any] | None = None


def _governance_form_response(item: HrGovernanceFormRecord) -> dict:
    return {
        "id": item.id,
        "form_code": item.form_code,
        "title": item.title,
        "subject_name": item.subject_name,
        "subject_code": item.subject_code,
        "department": item.department,
        "status": item.status,
        "submitted_by": item.submitted_by,
        "submitted_by_user_id": item.submitted_by_user_id,
        "payload": item.payload or {},
        "created_at": item.created_at.isoformat() if item.created_at else None,
        "updated_at": item.updated_at.isoformat() if item.updated_at else None,
    }


@router.get("/governance-forms")
def list_governance_forms(
    form_code: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    role_names = {r.name for r in user.roles}
    is_manager = bool(role_names & HR_REVIEWER_ROLES) or any(r.endswith("_HEAD") for r in role_names) or "DEPT_HEAD" in role_names
    query = db.query(HrGovernanceFormRecord)
    if form_code:
        query = query.filter(HrGovernanceFormRecord.form_code == form_code)
    if not is_manager:
        emp_name, _ = _resolve_employee_context(user, db)
        query = query.filter(
            (HrGovernanceFormRecord.submitted_by_user_id == user.id)
            | (HrGovernanceFormRecord.subject_name.ilike(emp_name))
        )
    items = query.order_by(HrGovernanceFormRecord.id.desc()).all()
    return {"items": [_governance_form_response(item) for item in items]}


@router.post("/governance-forms", status_code=status.HTTP_201_CREATED)
def create_governance_form(
    body: GovernanceFormCreatePayload,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    emp_name, _ = _resolve_employee_context(user, db)
    record = HrGovernanceFormRecord(
        form_code=body.form_code.strip(),
        title=body.title.strip(),
        subject_name=body.subject_name.strip(),
        subject_code=body.subject_code.strip(),
        department=body.department.strip() or "General",
        status=body.status.strip() or "Submitted",
        submitted_by=emp_name or user.username,
        submitted_by_user_id=user.id,
        payload=body.payload or {},
    )
    db.add(record)
    db.flush()
    db.add(
        AuditLog(
            user_id=user.id,
            action="CREATE",
            entity_type="HrGovernanceFormRecord",
            entity_id=str(record.id),
            details=f"{record.form_code} ({record.title}) for {record.subject_name}",
        )
    )
    db.commit()
    db.refresh(record)
    return {"ok": True, "item": _governance_form_response(record)}


@router.patch("/governance-forms/{record_id}")
def update_governance_form(
    record_id: int,
    body: GovernanceFormUpdatePayload,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    record = db.get(HrGovernanceFormRecord, record_id)
    if not record:
        raise HTTPException(status_code=404, detail="HR form record not found")

    role_names = {r.name for r in user.roles}
    is_manager = bool(role_names & HR_REVIEWER_ROLES) or any(r.endswith("_HEAD") for r in role_names) or "DEPT_HEAD" in role_names
    if not is_manager and record.submitted_by_user_id != user.id:
        raise HTTPException(status_code=403, detail="Not authorized to update this form record")

    if body.status is not None:
        record.status = body.status.strip()
    if body.payload is not None:
        merged = dict(record.payload or {})
        merged.update(body.payload)
        record.payload = merged
    record.updated_at = datetime.utcnow()

    db.add(
        AuditLog(
            user_id=user.id,
            action="UPDATE",
            entity_type="HrGovernanceFormRecord",
            entity_id=str(record.id),
            details=f"{record.form_code} updated to {record.status}",
        )
    )
    db.commit()
    db.refresh(record)
    return {"ok": True, "item": _governance_form_response(record)}


@router.get("/payroll/advances")
def list_salary_advances(
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    _seed_employees_if_empty(db)
    is_hr = any(role.name in HR_PORTAL_ROLES for role in user.roles) or (user.username or "").lower() in ("khizra", "hr_officer", "cfo", "admin_officer", "ceo")

    query = db.query(HrSalaryAdvance)
    if not is_hr:
        emp = db.query(HrEmployee).filter(
            (HrEmployee.user_id == user.id) |
            (HrEmployee.email == user.username) |
            (HrEmployee.name.ilike(user.username))
        ).first()
        mapped_name = DEMO_USERNAME_MAP.get((user.username or "").lower(), (user.username,))[0]
        emp_ids = [user.id]
        if emp:
            emp_ids.append(emp.id)
        query = query.filter(
            (HrSalaryAdvance.employee_id.in_(emp_ids)) |
            (HrSalaryAdvance.employee_name.ilike(user.username)) |
            (HrSalaryAdvance.employee_name.ilike(mapped_name))
        )

    items = query.order_by(HrSalaryAdvance.requested_at.desc(), HrSalaryAdvance.id.desc()).all()

    results = []
    for a in items:
        emp_record = db.get(HrEmployee, a.employee_id)
        dept = emp_record.department if emp_record else "General"
        results.append({
            "id": a.id,
            "advance_no": f"ADV-{a.id:04d}",
            "employee_id": a.employee_id,
            "employee_name": a.employee_name,
            "department": dept,
            "amount": float(a.amount),
            "purpose": a.purpose,
            "repayment_months": a.repayment_months,
            "monthly_deduction": float(a.monthly_deduction),
            "remaining_balance": float(a.remaining_balance),
            "status": a.status,
            "requested_at": a.requested_at.isoformat() if a.requested_at else None,
            "approved_by": a.approved_by,
        })
    return results


@router.patch("/payroll/advances/{advance_id}")
def update_salary_advance_status(
    advance_id: int,
    payload: SalaryAdvanceActionRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_reviewer),
):
    adv = db.get(HrSalaryAdvance, advance_id)
    if not adv:
        raise HTTPException(status_code=404, detail="Salary advance request not found")

    act = payload.action.upper().strip()
    if act == "APPROVE":
        adv.status = "Approved"
        adv.approved_by = user.username
    elif act == "DISBURSE":
        adv.status = "Disbursed"
        adv.approved_by = adv.approved_by or user.username
    elif act == "REJECT":
        adv.status = "Rejected"
    else:
        raise HTTPException(status_code=400, detail=f"Invalid action: {payload.action}. Allowed: APPROVE, DISBURSE, REJECT")

    ticket = db.query(HrHelpdeskTicket).filter(
        (HrHelpdeskTicket.subject.ilike("%Salary Advance%")) &
        ((HrHelpdeskTicket.employee_name.ilike(adv.employee_name)) | (HrHelpdeskTicket.employee_id == adv.employee_id))
    ).order_by(HrHelpdeskTicket.id.desc()).first()

    if ticket:
        if act == "APPROVE":
            ticket.status = "In Progress"
            ticket.resolution_note = f"Salary advance request approved by {user.username}. Scheduled for bank disbursement."
        elif act == "DISBURSE":
            ticket.status = "Resolved"
            ticket.resolution_note = f"Disbursed via direct bank transfer by {user.username}. Deductions will apply in upcoming payroll."
        elif act == "REJECT":
            ticket.status = "Resolved"
            ticket.resolution_note = f"Salary advance request rejected: {payload.remarks or 'Not eligible at this time.'}"

    db.commit()
    db.refresh(adv)

    emp_record = db.get(HrEmployee, adv.employee_id)
    dept = emp_record.department if emp_record else "General"

    return {
        "ok": True,
        "message": f"Salary advance #{adv.id} marked as {adv.status}",
        "advance": {
            "id": adv.id,
            "advance_no": f"ADV-{adv.id:04d}",
            "employee_id": adv.employee_id,
            "employee_name": adv.employee_name,
            "department": dept,
            "amount": float(adv.amount),
            "purpose": adv.purpose,
            "repayment_months": adv.repayment_months,
            "monthly_deduction": float(adv.monthly_deduction),
            "remaining_balance": float(adv.remaining_balance),
            "status": adv.status,
            "requested_at": adv.requested_at.isoformat() if adv.requested_at else None,
            "approved_by": adv.approved_by,
        }
    }


# ---------------------------------------------------------------------------
# Phase 1 HR Governance Forms (F01, F02, F04-F08, F09, F14, F15, F16, F26)
# ---------------------------------------------------------------------------

class GovernanceFormCreatePayload(BaseModel):
    form_code: str = Field(min_length=3, max_length=30)
    title: str = Field(min_length=2, max_length=200)
    subject_name: str = Field(min_length=1, max_length=150)
    subject_code: str = Field(default="", max_length=60)
    department: str = Field(default="General", max_length=100)
    status: str = Field(default="Submitted", max_length=40)
    payload: dict[str, Any] = Field(default_factory=dict)


class GovernanceFormUpdatePayload(BaseModel):
    status: str | None = Field(default=None, max_length=40)
    payload: dict[str, Any] | None = None


def _governance_form_response(item: HrGovernanceFormRecord) -> dict:
    return {
        "id": item.id,
        "form_code": item.form_code,
        "title": item.title,
        "subject_name": item.subject_name,
        "subject_code": item.subject_code,
        "department": item.department,
        "status": item.status,
        "submitted_by": item.submitted_by,
        "submitted_by_user_id": item.submitted_by_user_id,
        "payload": item.payload or {},
        "created_at": item.created_at.isoformat() if item.created_at else None,
        "updated_at": item.updated_at.isoformat() if item.updated_at else None,
    }


@router.get("/governance-forms")
def list_governance_forms(
    form_code: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    role_names = {r.name for r in user.roles}
    is_manager = bool(role_names & HR_REVIEWER_ROLES) or any(r.endswith("_HEAD") for r in role_names) or "DEPT_HEAD" in role_names
    query = db.query(HrGovernanceFormRecord)
    if form_code:
        query = query.filter(HrGovernanceFormRecord.form_code == form_code)
    if not is_manager:
        emp_name, _ = _resolve_employee_context(user, db)
        query = query.filter(
            (HrGovernanceFormRecord.submitted_by_user_id == user.id)
            | (HrGovernanceFormRecord.subject_name.ilike(emp_name))
        )
    items = query.order_by(HrGovernanceFormRecord.id.desc()).all()
    return {"items": [_governance_form_response(item) for item in items]}


@router.post("/governance-forms", status_code=status.HTTP_201_CREATED)
def create_governance_form(
    body: GovernanceFormCreatePayload,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    emp_name, _ = _resolve_employee_context(user, db)
    record = HrGovernanceFormRecord(
        form_code=body.form_code.strip(),
        title=body.title.strip(),
        subject_name=body.subject_name.strip(),
        subject_code=body.subject_code.strip(),
        department=body.department.strip() or "General",
        status=body.status.strip() or "Submitted",
        submitted_by=emp_name or user.username,
        submitted_by_user_id=user.id,
        payload=body.payload or {},
    )
    db.add(record)
    db.flush()
    db.add(
        AuditLog(
            user_id=user.id,
            action="CREATE",
            entity_type="HrGovernanceFormRecord",
            entity_id=str(record.id),
            details=f"{record.form_code} ({record.title}) for {record.subject_name}",
        )
    )
    db.commit()
    db.refresh(record)
    return {"ok": True, "item": _governance_form_response(record)}


@router.patch("/governance-forms/{record_id}")
def update_governance_form(
    record_id: int,
    body: GovernanceFormUpdatePayload,
    db: Session = Depends(get_db),
    user: User = Depends(require_hr_portal_user),
):
    record = db.get(HrGovernanceFormRecord, record_id)
    if not record:
        raise HTTPException(status_code=404, detail="HR form record not found")

    role_names = {r.name for r in user.roles}
    is_manager = bool(role_names & HR_REVIEWER_ROLES) or any(r.endswith("_HEAD") for r in role_names) or "DEPT_HEAD" in role_names
    if not is_manager and record.submitted_by_user_id != user.id:
        raise HTTPException(status_code=403, detail="Not authorized to update this form record")

    if body.status is not None:
        record.status = body.status.strip()
    if body.payload is not None:
        merged = dict(record.payload or {})
        merged.update(body.payload)
        record.payload = merged
    record.updated_at = datetime.utcnow()

    db.add(
        AuditLog(
            user_id=user.id,
            action="UPDATE",
            entity_type="HrGovernanceFormRecord",
            entity_id=str(record.id),
            details=f"{record.form_code} updated to {record.status}",
        )
    )
    db.commit()
    db.refresh(record)
    return {"ok": True, "item": _governance_form_response(record)}


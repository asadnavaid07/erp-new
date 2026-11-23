from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, JSON, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class TaxDeclaration(Base):
    __tablename__ = "hr_tax_declarations"
    __table_args__ = (UniqueConstraint("employee_id", "file_hash", name="uq_hr_tax_declaration_file"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    employee_name: Mapped[str] = mapped_column(String(120), nullable=False)
    fiscal_year: Mapped[str] = mapped_column(String(20), nullable=False)
    category: Mapped[str] = mapped_column(String(60), nullable=False)
    declared_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    proof_document: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    file_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    file_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Pending")
    verified_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    verification_note: Mapped[str | None] = mapped_column(Text)


class HrHelpdeskTicket(Base):
    __tablename__ = "hr_helpdesk_tickets"
    __table_args__ = (UniqueConstraint("employee_id", "ticket_no", name="uq_hr_helpdesk_employee_ticket"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ticket_no: Mapped[str] = mapped_column(String(30), nullable=False, unique=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    employee_name: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Unassigned")
    category: Mapped[str] = mapped_column(String(60), nullable=False)
    subject: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="Medium")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Open")
    resolution_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class HrLeaveRequest(Base):
    __tablename__ = "hr_leave_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    employee_name: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Unassigned")
    leave_type: Mapped[str] = mapped_column(String(40), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    total_days: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    is_half_day: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Pending Approval")
    applied_on: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    approved_by: Mapped[str | None] = mapped_column(String(120))
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime)


class HrAttendanceRecord(Base):
    __tablename__ = "hr_attendance_records"
    __table_args__ = (UniqueConstraint("employee_id", "attendance_date", name="uq_hr_attendance_employee_day"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    employee_name: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Unassigned")
    attendance_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    shift: Mapped[str] = mapped_column(String(80), nullable=False, default="General Day (09:00 - 18:00)")
    check_in: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    check_out: Mapped[datetime | None] = mapped_column(DateTime)
    location: Mapped[str] = mapped_column(String(120), nullable=False, default="Web Check-In")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Present")


class HrExpenseClaim(Base):
    __tablename__ = "hr_expense_claims"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    employee_name: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Unassigned")
    expense_date: Mapped[date] = mapped_column(Date, nullable=False)
    category: Mapped[str] = mapped_column(String(60), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    has_receipt: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    receipt_name: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Submitted")
    approver: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class HrTravelRequest(Base):
    __tablename__ = "hr_travel_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    employee_name: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Unassigned")
    destination: Mapped[str] = mapped_column(String(200), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    purpose: Mapped[str] = mapped_column(Text, nullable=False)
    estimated_expense: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    advance_requested: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False, default=Decimal("0"))
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Pending Approval")
    reviewed_by: Mapped[str | None] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class HrPortalSnapshot(Base):
    """Shared persisted state for HR operations that are maintained as lists in the portal UI."""

    __tablename__ = "hr_portal_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    module: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    payload: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    updated_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class HrEmployee(Base):
    """Production employee master record persisted in PostgreSQL / SQLite."""

    __tablename__ = "hr_employees"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(60), nullable=False, default="")
    avatar: Mapped[str] = mapped_column(String(10), nullable=False, default="")
    gender: Mapped[str] = mapped_column(String(20), nullable=False, default="Male")
    dob: Mapped[str] = mapped_column(String(20), nullable=False, default="")
    cnic: Mapped[str] = mapped_column(String(30), nullable=False, default="")
    department: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    designation: Mapped[str] = mapped_column(String(120), nullable=False)
    joining_date: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Active")
    employment_type: Mapped[str] = mapped_column(String(30), nullable=False, default="Full Time")
    reports_to: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    reporting_head: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    location: Mapped[str] = mapped_column(String(120), nullable=False, default="Lahore HQ")
    base_salary: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False, default=Decimal("0"))
    bank_name: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    iban: Mapped[str] = mapped_column(String(60), nullable=False, default="")
    blood_group: Mapped[str] = mapped_column(String(10), nullable=False, default="")
    emergency_contact: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    assets: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    onboarding_checklist: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    exit_details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class HrCompanyLetter(Base):
    """Official company letters, bonafide certificates, and NOC records."""

    __tablename__ = "hr_company_letters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    letter_ref: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    employee_name: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str] = mapped_column(String(120), nullable=False, default="Unassigned")
    letter_type: Mapped[str] = mapped_column(String(100), nullable=False)
    recipient: Mapped[str] = mapped_column(String(200), nullable=False)
    purpose: Mapped[str] = mapped_column(String(500), nullable=False)
    content: Mapped[str | None] = mapped_column(Text)
    signatory_name: Mapped[str] = mapped_column(String(120), nullable=False, default="Syed Ali Shah")
    signatory_title: Mapped[str] = mapped_column(String(120), nullable=False, default="Senior Administration & HR Officer")
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Issued")
    issued_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

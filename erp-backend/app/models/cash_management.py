from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy import event as sqlalchemy_event
from sqlalchemy.orm import Session as OrmSession

from app.database import Base


class CashAccount(Base):
    __tablename__ = "cash_accounts"
    __table_args__ = (
        CheckConstraint("account_type IN ('COMPANY', 'EMPLOYEE')", name="ck_cash_account_type"),
        CheckConstraint("status IN ('ACTIVE', 'INACTIVE')", name="ck_cash_account_status"),
        Index("uq_cash_accounts_company", "account_type", unique=True, sqlite_where=text("account_type = 'COMPANY'"), postgresql_where=text("account_type = 'COMPANY'")),
        Index("uq_cash_accounts_employee_owner", "owner_user_id", unique=True, sqlite_where=text("account_type = 'EMPLOYEE' AND owner_user_id IS NOT NULL"), postgresql_where=text("account_type = 'EMPLOYEE' AND owner_user_id IS NOT NULL")),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_name: Mapped[str] = mapped_column(String(200), nullable=False)
    account_type: Mapped[str] = mapped_column(String(20), nullable=False)
    # Identity is shared through the backend's users table.
    owner_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=True, index=True)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="PKR", server_default="PKR")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ACTIVE", server_default="ACTIVE")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    ledger_account: Mapped["CashLedgerAccount | None"] = relationship(back_populates="cash_account", uselist=False, cascade="all, delete-orphan")
    owner: Mapped["User | None"] = relationship(foreign_keys=[owner_user_id])


class ExpenseCategory(Base):
    __tablename__ = "expense_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    description: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=true())
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    ledger_account: Mapped["CashLedgerAccount | None"] = relationship(back_populates="expense_category", uselist=False)


class CashLedgerAccount(Base):
    """Shared account namespace for cash assets and expense accounts."""
    __tablename__ = "cash_ledger_accounts"
    __table_args__ = (
        CheckConstraint("account_kind IN ('CASH', 'EXPENSE', 'EQUITY')", name="ck_cash_ledger_account_kind"),
        CheckConstraint("(account_kind = 'CASH' AND cash_account_id IS NOT NULL AND expense_category_id IS NULL) OR (account_kind = 'EXPENSE' AND cash_account_id IS NULL AND expense_category_id IS NOT NULL) OR (account_kind = 'EQUITY' AND cash_account_id IS NULL AND expense_category_id IS NULL)", name="ck_cash_ledger_account_target"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_name: Mapped[str] = mapped_column(String(200), nullable=False)
    account_kind: Mapped[str] = mapped_column(String(20), nullable=False)
    cash_account_id: Mapped[int | None] = mapped_column(ForeignKey("cash_accounts.id", ondelete="RESTRICT"), unique=True)
    expense_category_id: Mapped[int | None] = mapped_column(ForeignKey("expense_categories.id", ondelete="RESTRICT"), unique=True)
    cash_account: Mapped[CashAccount | None] = relationship(back_populates="ledger_account")
    expense_category: Mapped[ExpenseCategory | None] = relationship(back_populates="ledger_account")


class CashTransaction(Base):
    __tablename__ = "cash_transactions"
    __table_args__ = (
        CheckConstraint("transaction_type IN ('ALLOCATION', 'EXPENSE', 'REFUND', 'RETURN', 'ADJUSTMENT')", name="ck_cash_transaction_type"),
        CheckConstraint("status IN ('POSTED', 'REVERSED')", name="ck_cash_transaction_status"),
        UniqueConstraint("reversal_of_id", name="uq_cash_transaction_reversal_of"),
        Index("ix_cash_transactions_reference", "transaction_reference", unique=True),
        Index("ix_cash_transactions_date", "transaction_date"),
        Index("ix_cash_transactions_reference_target", "reference_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    transaction_reference: Mapped[str] = mapped_column(String(80), nullable=False)
    transaction_type: Mapped[str] = mapped_column(String(20), nullable=False)
    reference_id: Mapped[int | None] = mapped_column(Integer)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    transaction_date: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="POSTED", server_default="POSTED")
    reversal_of_id: Mapped[int | None] = mapped_column(ForeignKey("cash_transactions.id", ondelete="RESTRICT"))
    idempotency_key: Mapped[str | None] = mapped_column(String(120), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    # No delete cascade: the ledger's FK must block removal of posted history.
    entries: Mapped[list["CashTransactionEntry"]] = relationship(back_populates="transaction", passive_deletes=True)
    reversal_of: Mapped["CashTransaction | None"] = relationship(remote_side="CashTransaction.id", back_populates="reversal")
    reversal: Mapped["CashTransaction | None"] = relationship(back_populates="reversal_of", uselist=False)


class CashTransactionEntry(Base):
    __tablename__ = "cash_transaction_entries"
    __table_args__ = (
        CheckConstraint("entry_type IN ('DEBIT', 'CREDIT')", name="ck_cash_entry_type"),
        CheckConstraint("amount > 0", name="ck_cash_entry_positive_amount"),
        Index("ix_cash_entries_account", "account_id"),
        Index("ix_cash_entries_transaction", "transaction_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    transaction_id: Mapped[int] = mapped_column(ForeignKey("cash_transactions.id", ondelete="RESTRICT"), nullable=False)
    account_id: Mapped[int] = mapped_column(ForeignKey("cash_ledger_accounts.id", ondelete="RESTRICT"), nullable=False)
    entry_type: Mapped[str] = mapped_column(String(10), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    transaction: Mapped[CashTransaction] = relationship(back_populates="entries")
    account: Mapped[CashLedgerAccount] = relationship()


class CashAllocation(Base):
    __tablename__ = "cash_allocations"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_cash_allocation_positive_amount"),
        CheckConstraint("allocation_type IN ('INITIAL', 'MONTHLY', 'ADDITIONAL')", name="ck_cash_allocation_type"),
        CheckConstraint("status IN ('INITIATED', 'ACKNOWLEDGED', 'POSTED', 'CANCELLED')", name="ck_cash_allocation_status"),
        Index("ix_cash_allocations_employee_date", "employee_id", "allocation_date"),
        Index("ix_cash_allocations_source", "source_account_id"),
        Index("ix_cash_allocations_destination", "destination_account_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    allocation_reference: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    source_account_id: Mapped[int] = mapped_column(ForeignKey("cash_accounts.id", ondelete="RESTRICT"), nullable=False)
    destination_account_id: Mapped[int] = mapped_column(ForeignKey("cash_accounts.id", ondelete="RESTRICT"), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    allocation_type: Mapped[str] = mapped_column(String(20), nullable=False)
    allocation_date: Mapped[date] = mapped_column(Date, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="INITIATED", server_default="INITIATED")
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime)
    transaction_id: Mapped[int | None] = mapped_column(ForeignKey("cash_transactions.id", ondelete="RESTRICT"), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class Expense(Base):
    __tablename__ = "expenses"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_expense_positive_amount"),
        CheckConstraint("status IN ('SUBMITTED', 'REVIEWED', 'FLAGGED', 'RESOLVED', 'REVERSED')", name="ck_expense_status"),
        Index("ix_expenses_employee_date", "employee_id", "purchase_date"),
        Index("ix_expenses_cash_account", "cash_account_id"),
        Index("ix_expenses_transaction", "transaction_id"),
        Index("ix_expenses_category", "category_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    expense_reference: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    cash_account_id: Mapped[int] = mapped_column(ForeignKey("cash_accounts.id", ondelete="RESTRICT"), nullable=False)
    category_id: Mapped[int] = mapped_column(ForeignKey("expense_categories.id", ondelete="RESTRICT"), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    vendor_name: Mapped[str | None] = mapped_column(String(200))
    invoice_number: Mapped[str | None] = mapped_column(String(100))
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    purchase_date: Mapped[date] = mapped_column(Date, nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="SUBMITTED", server_default="SUBMITTED")
    transaction_id: Mapped[int | None] = mapped_column(ForeignKey("cash_transactions.id", ondelete="RESTRICT"), unique=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    attachments: Mapped[list["ExpenseAttachment"]] = relationship(back_populates="expense", cascade="all, delete-orphan", passive_deletes=True)
    reviews: Mapped[list["ExpenseReview"]] = relationship(back_populates="expense", cascade="all, delete-orphan", passive_deletes=True)


class ExpenseAttachment(Base):
    __tablename__ = "expense_attachments"
    __table_args__ = (
        Index("ix_expense_attachments_expense", "expense_id"),
        Index("uq_expense_attachment_expense_hash", "expense_id", "file_hash", unique=True),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    expense_id: Mapped[int] = mapped_column(ForeignKey("expenses.id", ondelete="RESTRICT"), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(1024), nullable=False)
    file_type: Mapped[str | None] = mapped_column(String(100))
    file_size: Mapped[int | None] = mapped_column(Integer)
    file_hash: Mapped[str | None] = mapped_column(String(128))
    uploaded_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    expense: Mapped[Expense] = relationship(back_populates="attachments")


class ExpenseReview(Base):
    __tablename__ = "expense_reviews"
    __table_args__ = (
        CheckConstraint("review_status IN ('REVIEWED', 'FLAGGED', 'RESOLVED')", name="ck_expense_review_status"),
        Index("ix_expense_reviews_expense", "expense_id"),
        Index("ix_expense_reviews_reviewer", "reviewed_by"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    expense_id: Mapped[int] = mapped_column(ForeignKey("expenses.id", ondelete="RESTRICT"), nullable=False)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    review_status: Mapped[str] = mapped_column(String(20), nullable=False)
    comments: Mapped[str | None] = mapped_column(Text)
    reviewed_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    expense: Mapped[Expense] = relationship(back_populates="reviews")


class CashReconciliation(Base):
    __tablename__ = "cash_reconciliations"
    __table_args__ = (
        CheckConstraint("expected_balance >= 0 AND actual_balance >= 0", name="ck_reconciliation_nonnegative_balances"),
        CheckConstraint("status IN ('SUBMITTED', 'REVIEWED', 'DISCREPANCY', 'RESOLVED')", name="ck_reconciliation_status"),
        Index("ix_cash_reconciliations_employee", "employee_id"),
        Index("ix_cash_reconciliations_account", "cash_account_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    cash_account_id: Mapped[int] = mapped_column(ForeignKey("cash_accounts.id", ondelete="RESTRICT"), nullable=False)
    expected_balance: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    actual_balance: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    difference: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    explanation: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="SUBMITTED", server_default="SUBMITTED")
    requested_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    submitted_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime)


class CashReconciliationRequest(Base):
    __tablename__ = "cash_reconciliation_requests"
    __table_args__ = (
        CheckConstraint("status IN ('REQUESTED', 'RESPONDED', 'CANCELLED')", name="ck_cash_reconciliation_request_status"),
        Index("ix_cash_reconciliation_request_employee_status", "employee_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    requested_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    request_note: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="REQUESTED", server_default="REQUESTED")
    reconciliation_id: Mapped[int | None] = mapped_column(ForeignKey("cash_reconciliations.id", ondelete="RESTRICT"), unique=True)
    requested_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime)


class AdditionalCashRequest(Base):
    __tablename__ = "additional_cash_requests"
    __table_args__ = (
        CheckConstraint("requested_amount > 0", name="ck_additional_cash_request_positive_amount"),
        CheckConstraint("approved_amount IS NULL OR (approved_amount > 0 AND approved_amount <= requested_amount)", name="ck_additional_cash_request_approved_amount"),
        CheckConstraint("status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'DISBURSED')", name="ck_additional_cash_request_status"),
        Index("ix_additional_cash_request_employee_status", "employee_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    request_reference: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    requested_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING", server_default="PENDING")
    requested_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    approved_amount: Mapped[Decimal | None] = mapped_column(Numeric(18, 2))
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime)
    decision_reason: Mapped[str | None] = mapped_column(Text)
    allocation_id: Mapped[int | None] = mapped_column(ForeignKey("cash_allocations.id", ondelete="RESTRICT"), unique=True)
    actual_disbursed_amount: Mapped[Decimal | None] = mapped_column(Numeric(18, 2))
    disbursed_at: Mapped[datetime | None] = mapped_column(DateTime)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class AdditionalCashRequestAttachment(Base):
    __tablename__ = "additional_cash_request_attachments"
    __table_args__ = (
        UniqueConstraint("request_id", "file_hash", name="uq_cash_request_attachment_hash"),
        Index("ix_cash_request_attachment_request", "request_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("additional_cash_requests.id", ondelete="RESTRICT"), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    file_type: Mapped[str | None] = mapped_column(String(100))
    file_size: Mapped[int | None] = mapped_column(Integer)
    file_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    uploaded_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    uploaded_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class CashAdjustment(Base):
    __tablename__ = "cash_adjustments"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_cash_adjustment_positive_amount"),
        CheckConstraint("adjustment_type IN ('INCREASE', 'DECREASE')", name="ck_cash_adjustment_type"),
        Index("ix_cash_adjustments_account", "cash_account_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    cash_account_id: Mapped[int] = mapped_column(ForeignKey("cash_accounts.id", ondelete="RESTRICT"), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    adjustment_type: Mapped[str] = mapped_column(String(20), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    transaction_id: Mapped[int] = mapped_column(ForeignKey("cash_transactions.id", ondelete="RESTRICT"), nullable=False, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_logs_entity", "entity_type", "entity_id"), Index("ix_audit_logs_created_at", "created_at"))

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(100), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(100), nullable=False)
    old_values: Mapped[dict | None] = mapped_column(JSON)
    new_values: Mapped[dict | None] = mapped_column(JSON)
    ip_address: Mapped[str | None] = mapped_column(String(45))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class BudgetPeriod(Base):
    __tablename__ = "budget_periods"
    __table_args__ = (
        CheckConstraint("end_date >= start_date", name="ck_budget_period_date_range"),
        CheckConstraint("status IN ('PLANNED', 'ACTIVE', 'CLOSED')", name="ck_budget_period_status"),
        UniqueConstraint("start_date", "end_date", name="uq_budget_period_range"),
        Index("ix_budget_period_dates", "start_date", "end_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    period_name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PLANNED", server_default="PLANNED")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


@sqlalchemy_event.listens_for(OrmSession, "before_flush")
def enforce_balanced_new_transactions(session, _flush_context, _instances):
    """Reject any new posted transaction whose in-memory entries do not balance."""
    for transaction in session.new:
        if isinstance(transaction, CashTransaction) and (transaction.status or "POSTED") == "POSTED":
            entries = list(transaction.entries)
            debit = sum((entry.amount for entry in entries if entry.entry_type == "DEBIT"), Decimal("0.00"))
            credit = sum((entry.amount for entry in entries if entry.entry_type == "CREDIT"), Decimal("0.00"))
            if not entries or debit <= 0 or debit != credit:
                raise ValueError("Posted cash transactions must have positive, balanced debit and credit entries")

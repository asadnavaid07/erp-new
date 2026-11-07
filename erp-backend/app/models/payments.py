"""Local, double-entry accounting records used by the Payments module."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, Numeric, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class FinanceCompany(Base):
    __tablename__ = "finance_companies"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    base_currency: Mapped[str] = mapped_column(String(3), nullable=False, default="PKR", server_default="PKR")
    receivable_account_id: Mapped[int | None] = mapped_column(ForeignKey("finance_accounts.id", ondelete="RESTRICT"))
    payable_account_id: Mapped[int | None] = mapped_column(ForeignKey("finance_accounts.id", ondelete="RESTRICT"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("1"))


class FinanceCompanyAccess(Base):
    __tablename__ = "finance_company_access"
    __table_args__ = (UniqueConstraint("company_id", "user_id", name="uq_finance_company_user"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("finance_companies.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class FinanceAccount(Base):
    __tablename__ = "finance_accounts"
    __table_args__ = (UniqueConstraint("company_id", "code", name="uq_finance_account_company_code"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("finance_companies.id", ondelete="RESTRICT"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    account_type: Mapped[str] = mapped_column(String(20), nullable=False)  # ASSET, LIABILITY, EQUITY, INCOME, EXPENSE
    is_group: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))
    is_reconciliation_account: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="PKR", server_default="PKR")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("1"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class FinanceParty(Base):
    __tablename__ = "finance_parties"
    __table_args__ = (UniqueConstraint("company_id", "party_type", "name", name="uq_finance_party_company_type_name"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("finance_companies.id", ondelete="RESTRICT"), nullable=False, index=True)
    party_type: Mapped[str] = mapped_column(String(12), nullable=False)  # CUSTOMER or SUPPLIER
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="PKR", server_default="PKR")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("1"))


class FinanceInvoice(Base):
    __tablename__ = "finance_invoices"
    __table_args__ = (
        UniqueConstraint("company_id", "invoice_type", "number", name="uq_finance_invoice_company_type_number"),
        CheckConstraint("total_amount > 0 AND outstanding_amount >= 0 AND outstanding_amount <= total_amount", name="ck_finance_invoice_amounts"),
        Index("ix_finance_invoice_open", "company_id", "invoice_type", "status", "due_date"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("finance_companies.id", ondelete="RESTRICT"), nullable=False)
    party_id: Mapped[int] = mapped_column(ForeignKey("finance_parties.id", ondelete="RESTRICT"), nullable=False, index=True)
    settlement_account_id: Mapped[int] = mapped_column(ForeignKey("finance_accounts.id", ondelete="RESTRICT"), nullable=False)
    offset_account_id: Mapped[int] = mapped_column(ForeignKey("finance_accounts.id", ondelete="RESTRICT"), nullable=False)
    number: Mapped[str] = mapped_column(String(60), nullable=False)
    invoice_type: Mapped[str] = mapped_column(String(12), nullable=False)  # SALES (receivable) or PURCHASE (payable)
    posting_date: Mapped[date] = mapped_column(Date, nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    outstanding_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="SUBMITTED", server_default="SUBMITTED")
    description: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class PaymentDocument(Base):
    __tablename__ = "payment_documents"
    __table_args__ = (UniqueConstraint("document_type", "number", name="uq_payment_document_number"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    document_type: Mapped[str] = mapped_column(String(24), nullable=False)  # PAYMENT_REQUEST, PAYMENT_ENTRY, PAYMENT_ORDER
    number: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="DRAFT", server_default="DRAFT")
    company_id: Mapped[int] = mapped_column(ForeignKey("finance_companies.id", ondelete="RESTRICT"), nullable=False, index=True)
    payment_type: Mapped[str | None] = mapped_column(String(12))  # RECEIVE, PAY, INTERNAL_TRANSFER
    party_type: Mapped[str | None] = mapped_column(String(12))
    party_id: Mapped[int | None] = mapped_column(ForeignKey("finance_parties.id", ondelete="RESTRICT"), index=True)
    invoice_id: Mapped[int | None] = mapped_column(ForeignKey("finance_invoices.id", ondelete="RESTRICT"), index=True)
    source_account_id: Mapped[int | None] = mapped_column(ForeignKey("finance_accounts.id", ondelete="RESTRICT"))
    target_account_id: Mapped[int | None] = mapped_column(ForeignKey("finance_accounts.id", ondelete="RESTRICT"))
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    allocated_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0"), server_default="0")
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="PKR", server_default="PKR")
    posting_date: Mapped[date] = mapped_column(Date, nullable=False)
    reference_number: Mapped[str | None] = mapped_column(String(100))
    reference_date: Mapped[date | None] = mapped_column(Date)
    mode_of_payment: Mapped[str | None] = mapped_column(String(40))
    remarks: Mapped[str | None] = mapped_column(Text)
    payment_request_id: Mapped[int | None] = mapped_column(ForeignKey("payment_documents.id", ondelete="RESTRICT"))
    linked_payment_id: Mapped[int | None] = mapped_column(ForeignKey("payment_documents.id", ondelete="RESTRICT"))
    payment_order_id: Mapped[int | None] = mapped_column(ForeignKey("payment_documents.id", ondelete="RESTRICT"))
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    submitted_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime)


class PaymentAllocation(Base):
    __tablename__ = "payment_allocations"
    __table_args__ = (
        UniqueConstraint("payment_id", "invoice_id", name="uq_payment_invoice_allocation"),
        CheckConstraint("amount > 0", name="ck_payment_allocation_positive"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    payment_id: Mapped[int] = mapped_column(ForeignKey("payment_documents.id", ondelete="RESTRICT"), nullable=False, index=True)
    invoice_id: Mapped[int] = mapped_column(ForeignKey("finance_invoices.id", ondelete="RESTRICT"), nullable=False, index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class PaymentOrderLine(Base):
    __tablename__ = "payment_order_lines"
    __table_args__ = (UniqueConstraint("order_id", "invoice_id", name="uq_payment_order_invoice"), CheckConstraint("amount > 0", name="ck_payment_order_line_positive"))
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("payment_documents.id", ondelete="RESTRICT"), nullable=False, index=True)
    invoice_id: Mapped[int] = mapped_column(ForeignKey("finance_invoices.id", ondelete="RESTRICT"), nullable=False, index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)


class GeneralLedgerEntry(Base):
    __tablename__ = "general_ledger_entries"
    __table_args__ = (
        CheckConstraint("debit >= 0 AND credit >= 0 AND ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))", name="ck_gl_one_sided_positive"),
        Index("ix_gl_company_date_account", "company_id", "posting_date", "account_id"),
        Index("ix_gl_voucher", "voucher_type", "voucher_id"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("finance_companies.id", ondelete="RESTRICT"), nullable=False)
    account_id: Mapped[int] = mapped_column(ForeignKey("finance_accounts.id", ondelete="RESTRICT"), nullable=False)
    party_id: Mapped[int | None] = mapped_column(ForeignKey("finance_parties.id", ondelete="RESTRICT"))
    invoice_id: Mapped[int | None] = mapped_column(ForeignKey("finance_invoices.id", ondelete="RESTRICT"))
    voucher_type: Mapped[str] = mapped_column(String(24), nullable=False)
    voucher_id: Mapped[int] = mapped_column(Integer, nullable=False)
    posting_date: Mapped[date] = mapped_column(Date, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    debit: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0"), server_default="0")
    credit: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0"), server_default="0")
    reversal_of_id: Mapped[int | None] = mapped_column(ForeignKey("general_ledger_entries.id", ondelete="RESTRICT"))
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class PaymentAuditEvent(Base):
    __tablename__ = "payment_audit_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    document_id: Mapped[int | None] = mapped_column(ForeignKey("payment_documents.id", ondelete="RESTRICT"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    details: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

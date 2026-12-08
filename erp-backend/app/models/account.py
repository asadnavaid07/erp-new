from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    account_code: Mapped[str] = mapped_column(String(30), unique=True, index=True, nullable=False)
    account_name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    parent_code: Mapped[str | None] = mapped_column(String(30), nullable=True)
    parent_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    root_type: Mapped[str] = mapped_column(String(50), index=True, nullable=False)  # Asset, Liability, Equity, Income, Expense
    account_type: Mapped[str] = mapped_column(String(100), nullable=False, default="Ledger")
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="PKR")
    is_group: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    balance: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    company: Mapped[str] = mapped_column(String(100), nullable=False, default="Al-Rahim Group of Companies")
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Active")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class JournalEntry(Base):
    __tablename__ = "journal_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    entry_number: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    voucher_type: Mapped[str] = mapped_column(String(50), nullable=False, default="Journal Entry")
    posting_date: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    company: Mapped[str] = mapped_column(String(100), nullable=False, default="Al-Rahim Group of Companies")
    reference_no: Mapped[str | None] = mapped_column(String(100), nullable=True)
    reference_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    total_debit: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    total_credit: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    difference: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    user_remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Draft")  # Draft, Submitted, Cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    items: Mapped[list["JournalEntryItem"]] = relationship(
        "JournalEntryItem",
        back_populates="journal_entry",
        cascade="all, delete-orphan",
        order_by="JournalEntryItem.id"
    )


class JournalEntryItem(Base):
    __tablename__ = "journal_entry_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    journal_entry_id: Mapped[int] = mapped_column(Integer, ForeignKey("journal_entries.id", ondelete="CASCADE"), index=True, nullable=False)
    account_code: Mapped[str] = mapped_column(String(30), index=True, nullable=False)
    account_name: Mapped[str] = mapped_column(String(200), nullable=False)
    party_type: Mapped[str | None] = mapped_column(String(50), nullable=True)  # Customer, Supplier, Employee
    party: Mapped[str | None] = mapped_column(String(200), nullable=True)
    debit: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    credit: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    user_remark: Mapped[str | None] = mapped_column(String(250), nullable=True)

    journal_entry: Mapped["JournalEntry"] = relationship("JournalEntry", back_populates="items")

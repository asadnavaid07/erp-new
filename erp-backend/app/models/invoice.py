from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, DateTime, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    invoice_number: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        index=True,
        nullable=False
    )

    invoice_type: Mapped[str] = mapped_column(
        String(50),
        index=True,
        nullable=False,
        default="Sales Invoice"
    )

    party_name: Mapped[str] = mapped_column(
        String(200),
        index=True,
        nullable=False
    )

    party_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="Customer"
    )

    posting_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
        default=date.today
    )

    due_date: Mapped[date | None] = mapped_column(
        Date,
        nullable=True
    )

    company: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        default="Al-Rahim Group of Companies"
    )

    currency: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        default="PKR"
    )

    net_total: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    tax_rate: Mapped[Decimal] = mapped_column(
        Numeric(5, 2),
        nullable=False,
        default=Decimal("18.00")
    )

    tax_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    grand_total: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    paid_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    outstanding_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    status: Mapped[str] = mapped_column(
        String(50),
        index=True,
        nullable=False,
        default="Draft"
    )

    payment_terms: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        default="Net 30 Days"
    )

    remarks: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False
    )

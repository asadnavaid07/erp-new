from datetime import datetime, date
from decimal import Decimal

from sqlalchemy import Date, DateTime, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Asset(Base):
    __tablename__ = "assets"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    asset_code: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        index=True,
        nullable=False
    )

    asset_name: Mapped[str] = mapped_column(
        String(200),
        nullable=False
    )

    asset_category: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    location: Mapped[str] = mapped_column(
        String(200),
        nullable=False
    )

    available_for_use_date: Mapped[date | None] = mapped_column(
        Date,
        nullable=True
    )

    gross_purchase_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    # Standard ERP Fixed Asset fields
    salvage_value: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    depreciation_method: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="Straight Line"
    )

    total_number_of_depreciations: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=5
    )

    accumulated_depreciation: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    net_book_value: Mapped[Decimal] = mapped_column(
        Numeric(18, 2),
        nullable=False,
        default=Decimal("0.00")
    )

    custodian: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
        default="Tariq Mahmood"
    )

    status: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        default="Draft"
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

from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Integer, JSON, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def now():
    return datetime.now(timezone.utc)


class BuyingRecord(Base):
    __tablename__ = "buying_records"
    __table_args__ = (UniqueConstraint("company", "kind", "identity", name="uq_buying_identity"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    company: Mapped[str] = mapped_column(String(200), index=True)
    kind: Mapped[str] = mapped_column(String(50), index=True)
    identity: Mapped[str] = mapped_column(String(500))
    title: Mapped[str] = mapped_column(String(200))
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    docstatus: Mapped[int] = mapped_column(Integer, default=0)
    state: Mapped[str] = mapped_column(String(20), default="Open")
    archived: Mapped[bool] = mapped_column(default=False)
    amended_from: Mapped[int | None] = mapped_column(ForeignKey("buying_records.id"))
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=now, onupdate=now)
    lines: Mapped[list["BuyingLine"]] = relationship(back_populates="record", foreign_keys="BuyingLine.record_id", order_by="BuyingLine.position", cascade="all, delete-orphan")
    __mapper_args__ = {"version_id_col": version}


class BuyingLine(Base):
    __tablename__ = "buying_lines"
    id: Mapped[int] = mapped_column(primary_key=True)
    record_id: Mapped[int] = mapped_column(ForeignKey("buying_records.id", ondelete="RESTRICT"), index=True)
    position: Mapped[int] = mapped_column(Integer)
    item_id: Mapped[int] = mapped_column(ForeignKey("buying_records.id", ondelete="RESTRICT"))
    warehouse_id: Mapped[int | None] = mapped_column(ForeignKey("buying_records.id", ondelete="RESTRICT"))
    source_line_id: Mapped[int | None] = mapped_column(ForeignKey("buying_lines.id", ondelete="RESTRICT"), index=True)
    qty: Mapped[Decimal] = mapped_column(Numeric(20, 6))
    rate: Mapped[Decimal] = mapped_column(Numeric(20, 4))
    discount: Mapped[Decimal] = mapped_column(Numeric(9, 4), default=0)
    tax: Mapped[Decimal] = mapped_column(Numeric(9, 4), default=0)
    description: Mapped[str] = mapped_column(Text, default="")
    record: Mapped[BuyingRecord] = relationship(back_populates="lines", foreign_keys=[record_id])


class BuyingEvent(Base):
    __tablename__ = "buying_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    record_id: Mapped[int] = mapped_column(ForeignKey("buying_records.id"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    actor_name: Mapped[str] = mapped_column(String(80))
    action: Mapped[str] = mapped_column(String(1100))
    snapshot: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class BuyingPosting(Base):
    """Append-only Buying subledger. Cancellation appends equal reversal entries."""
    __tablename__ = "buying_postings"
    __table_args__ = (UniqueConstraint("record_id", "line_id", "account", "reversal", name="uq_buying_posting"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    record_id: Mapped[int] = mapped_column(ForeignKey("buying_records.id"), index=True)
    line_id: Mapped[int] = mapped_column(ForeignKey("buying_lines.id"))
    account: Mapped[str] = mapped_column(String(50))
    currency: Mapped[str] = mapped_column(String(3))
    quantity: Mapped[Decimal] = mapped_column(Numeric(20, 6), default=0)
    debit: Mapped[Decimal] = mapped_column(Numeric(20, 2), default=0)
    credit: Mapped[Decimal] = mapped_column(Numeric(20, 2), default=0)
    reversal: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class BuyingAttachment(Base):
    __tablename__ = "buying_attachments"
    __table_args__ = (UniqueConstraint("record_id", "sha256", name="uq_buying_attachment_hash"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    record_id: Mapped[int] = mapped_column(ForeignKey("buying_records.id"), index=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    actor_name: Mapped[str] = mapped_column(String(80))
    filename: Mapped[str] = mapped_column(String(255))
    storage_key: Mapped[str] = mapped_column(String(50), unique=True)
    content_type: Mapped[str] = mapped_column(String(100))
    size: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class BuyingSeedBatch(Base):
    """Manifest for repeatable, explicitly requested sample imports."""
    __tablename__ = "buying_seed_batches"
    company: Mapped[str] = mapped_column(String(200), primary_key=True)
    batch_key: Mapped[str] = mapped_column(String(100), primary_key=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    manifest: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

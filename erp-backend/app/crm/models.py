from datetime import date, datetime, timezone
from sqlalchemy import Date, DateTime, ForeignKey, Integer, JSON, String, Text, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class CRMRecord(Base):
    __tablename__ = "crm_records"
    __table_args__ = (Index("ix_crm_company_kind", "company", "kind"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(50), index=True)
    company: Mapped[str] = mapped_column(String(200))
    title: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(50))
    owner: Mapped[str] = mapped_column(String(200), default="")
    next_action: Mapped[str] = mapped_column(String(500), default="")
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    party_id: Mapped[int | None] = mapped_column(ForeignKey("crm_records.id"), nullable=True, index=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    archived: Mapped[bool] = mapped_column(default=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class CRMEvent(Base):
    __tablename__ = "crm_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    record_id: Mapped[int] = mapped_column(ForeignKey("crm_records.id"), index=True)
    action: Mapped[str] = mapped_column(String(100))
    detail: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class CRMEmailIdentity(Base):
    """Database uniqueness, including simultaneous create requests."""
    __tablename__ = "crm_email_identities"

    key: Mapped[str] = mapped_column(String(700), primary_key=True)
    record_id: Mapped[int] = mapped_column(ForeignKey("crm_records.id"), index=True)


class CRMSeedBatch(Base):
    """Repeatable manifest for explicitly requested fictional CRM datasets."""
    __tablename__ = "crm_seed_batches"
    company: Mapped[str] = mapped_column(String(200), primary_key=True)
    batch_key: Mapped[str] = mapped_column(String(100), primary_key=True)
    manifest: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

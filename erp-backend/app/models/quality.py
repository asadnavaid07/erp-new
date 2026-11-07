from datetime import date, datetime
from sqlalchemy import Boolean, Date, DateTime, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class QualityInspection(Base):
    __tablename__ = "quality_inspections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inspection_no: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    inspection_type: Mapped[str] = mapped_column(String(50), nullable=False)  # Incoming, In-Process, Final Delivery
    item_code: Mapped[str] = mapped_column(String(50), index=True, nullable=False)
    item_name: Mapped[str] = mapped_column(String(200), nullable=False)
    batch_no: Mapped[str] = mapped_column(String(50), nullable=False)
    sample_size: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    inspected_by: Mapped[str] = mapped_column(String(100), nullable=False)
    inspection_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    parameters_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    status: Mapped[str] = mapped_column(String(30), default="Accepted", nullable=False)  # Accepted, Rejected, Quarantined
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class QualityInspectionTemplate(Base):
    __tablename__ = "quality_inspection_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    template_code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    template_name: Mapped[str] = mapped_column(String(200), nullable=False)
    item_category: Mapped[str] = mapped_column(String(100), nullable=False)
    parameters_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)


class NonConformance(Base):
    __tablename__ = "quality_non_conformances"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    nc_code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    defect_type: Mapped[str] = mapped_column(String(100), nullable=False)
    severity: Mapped[str] = mapped_column(String(30), default="Major", nullable=False)  # Critical, Major, Minor
    department: Mapped[str] = mapped_column(String(100), nullable=False)
    batch_no: Mapped[str] = mapped_column(String(50), nullable=False)
    disposition: Mapped[str] = mapped_column(String(50), default="Rework", nullable=False)  # Rework, Scrap, Reject, Concession
    reported_by: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Open", nullable=False)  # Open, In Investigation, Closed
    resolution_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class QualityAction(Base):
    __tablename__ = "quality_actions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    action_no: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    action_type: Mapped[str] = mapped_column(String(50), default="Corrective", nullable=False)  # Corrective, Preventive
    nc_reference: Mapped[str | None] = mapped_column(String(50), nullable=True)
    root_cause: Mapped[str] = mapped_column(Text, nullable=False)
    action_plan: Mapped[str] = mapped_column(Text, nullable=False)
    assigned_to: Mapped[str] = mapped_column(String(100), nullable=False)
    target_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Planned", nullable=False)  # Planned, In Progress, Implemented, Verified
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class QualityReview(Base):
    __tablename__ = "quality_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    review_no: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    review_title: Mapped[str] = mapped_column(String(200), nullable=False)
    review_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    chairperson: Mapped[str] = mapped_column(String(100), nullable=False)
    objective_score: Mapped[int] = mapped_column(Integer, default=90, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Completed", nullable=False)  # Scheduled, Completed
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)


class QualityGoal(Base):
    __tablename__ = "quality_goals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    goal_code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    metric_name: Mapped[str] = mapped_column(String(100), nullable=False)
    target_value: Mapped[str] = mapped_column(String(50), nullable=False)
    actual_value: Mapped[str] = mapped_column(String(50), nullable=False)
    progress_pct: Mapped[int] = mapped_column(Integer, default=80, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="On Track", nullable=False)  # On Track, At Risk, Achieved
    period: Mapped[str] = mapped_column(String(50), default="Q4 2026", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)


class QualityFeedback(Base):
    __tablename__ = "quality_feedbacks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    feedback_no: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    customer_name: Mapped[str] = mapped_column(String(200), nullable=False)
    feedback_type: Mapped[str] = mapped_column(String(50), default="Complaint", nullable=False)  # Complaint, Commendation, Suggestion
    rating: Mapped[int] = mapped_column(Integer, default=4, nullable=False)  # 1 to 5
    comments: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Resolved", nullable=False)  # Pending, Investigating, Resolved
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

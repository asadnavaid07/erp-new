from datetime import date, datetime
from typing import Any, List, Optional
from pydantic import BaseModel


class QualityInspectionCreate(BaseModel):
    inspection_type: str = "Incoming"
    item_code: str
    item_name: str
    batch_no: str
    sample_size: int = 10
    inspected_by: str = "Quality Officer"
    inspection_date: Optional[date] = None
    parameters_json: str = "[]"
    status: str = "Accepted"
    remarks: Optional[str] = None


class QualityInspectionUpdate(BaseModel):
    status: Optional[str] = None
    remarks: Optional[str] = None


class NonConformanceCreate(BaseModel):
    title: str
    defect_type: str
    severity: str = "Major"
    department: str
    batch_no: str
    disposition: str = "Rework"
    reported_by: str = "Quality Lead"
    status: str = "Open"
    resolution_notes: Optional[str] = None


class NonConformanceUpdate(BaseModel):
    status: Optional[str] = None
    resolution_notes: Optional[str] = None
    disposition: Optional[str] = None


class QualityActionCreate(BaseModel):
    action_type: str = "Corrective"
    nc_reference: Optional[str] = None
    root_cause: str
    action_plan: str
    assigned_to: str
    target_date: date
    status: str = "Planned"


class QualityReviewCreate(BaseModel):
    review_title: str
    review_date: Optional[date] = None
    chairperson: str
    objective_score: int = 90
    status: str = "Completed"
    summary: str


class QualityGoalCreate(BaseModel):
    title: str
    metric_name: str
    target_value: str
    actual_value: str
    progress_pct: int = 50
    status: str = "On Track"
    period: str = "Q4 2026"


class QualityFeedbackCreate(BaseModel):
    customer_name: str
    feedback_type: str = "Complaint"
    rating: int = 4
    comments: str
    status: str = "Resolved"

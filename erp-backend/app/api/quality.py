import json
from datetime import date, datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.quality import (
    NonConformance,
    QualityAction,
    QualityFeedback,
    QualityGoal,
    QualityInspection,
    QualityInspectionTemplate,
    QualityReview,
)
from app.schemas.quality import (
    NonConformanceCreate,
    NonConformanceUpdate,
    QualityActionCreate,
    QualityFeedbackCreate,
    QualityGoalCreate,
    QualityInspectionCreate,
    QualityInspectionUpdate,
    QualityReviewCreate,
)

router = APIRouter(prefix="/api/quality", tags=["Quality"])


# =========================================================================
# Summary / KPIs
# =========================================================================
@router.get("/summary")
def get_quality_summary(db: Session = Depends(get_db)):
    total_inspections = db.query(QualityInspection).count()
    accepted_inspections = db.query(QualityInspection).filter(QualityInspection.status == "Accepted").count()
    rejected_inspections = db.query(QualityInspection).filter(QualityInspection.status == "Rejected").count()
    quarantined = db.query(QualityInspection).filter(QualityInspection.status == "Quarantined").count()

    pass_rate = round((accepted_inspections / max(1, total_inspections)) * 100, 1) if total_inspections > 0 else 98.4

    open_ncs = db.query(NonConformance).filter(NonConformance.status != "Closed").count()
    pending_actions = db.query(QualityAction).filter(QualityAction.status != "Verified").count()
    active_goals = db.query(QualityGoal).filter(QualityGoal.status == "On Track").count()

    return {
        "total_inspections": total_inspections,
        "pass_rate_pct": pass_rate,
        "accepted_count": accepted_inspections,
        "rejected_count": rejected_inspections,
        "quarantined_count": quarantined,
        "open_ncs": open_ncs,
        "pending_actions": pending_actions,
        "active_goals": active_goals,
        "certified_standard": "ISO 9001:2015 & OEKO-TEX Standard 100",
    }


# =========================================================================
# Inspections
# =========================================================================
@router.get("/inspections")
def list_inspections(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db)
):
    q = db.query(QualityInspection)
    if status_filter and status_filter != "All":
        q = q.filter(QualityInspection.status == status_filter)
    return q.order_by(QualityInspection.id.desc()).all()


@router.post("/inspections", status_code=status.HTTP_201_CREATED)
def create_inspection(payload: QualityInspectionCreate, db: Session = Depends(get_db)):
    count = db.query(QualityInspection).count()
    new_no = f"QI-2026-{String(count + 101).zfill(4)}" if False else f"QI-2026-{str(count + 101).zfill(4)}"
    insp = QualityInspection(
        inspection_no=new_no,
        inspection_type=payload.inspection_type,
        item_code=payload.item_code,
        item_name=payload.item_name,
        batch_no=payload.batch_no,
        sample_size=payload.sample_size,
        inspected_by=payload.inspected_by or "Quality Inspector",
        inspection_date=payload.inspection_date or date.today(),
        parameters_json=payload.parameters_json,
        status=payload.status,
        remarks=payload.remarks,
    )
    db.add(insp)
    db.commit()
    db.refresh(insp)
    return insp


@router.patch("/inspections/{inspection_id}")
def update_inspection(inspection_id: int, payload: QualityInspectionUpdate, db: Session = Depends(get_db)):
    insp = db.query(QualityInspection).filter(QualityInspection.id == inspection_id).first()
    if not insp:
        raise HTTPException(status_code=404, detail="Inspection not found")
    if payload.status:
        insp.status = payload.status
    if payload.remarks is not None:
        insp.remarks = payload.remarks
    db.commit()
    db.refresh(insp)
    return insp


# =========================================================================
# Templates
# =========================================================================
@router.get("/templates")
def list_templates(db: Session = Depends(get_db)):
    return db.query(QualityInspectionTemplate).order_by(QualityInspectionTemplate.id.asc()).all()


# =========================================================================
# Non Conformances
# =========================================================================
@router.get("/non-conformances")
def list_non_conformances(db: Session = Depends(get_db)):
    return db.query(NonConformance).order_by(NonConformance.id.desc()).all()


@router.post("/non-conformances", status_code=status.HTTP_201_CREATED)
def create_non_conformance(payload: NonConformanceCreate, db: Session = Depends(get_db)):
    count = db.query(NonConformance).count()
    new_no = f"NCR-2026-{str(count + 501).zfill(4)}"
    nc = NonConformance(
        nc_code=new_no,
        title=payload.title,
        defect_type=payload.defect_type,
        severity=payload.severity,
        department=payload.department,
        batch_no=payload.batch_no,
        disposition=payload.disposition,
        reported_by=payload.reported_by or "QA Officer",
        status=payload.status,
        resolution_notes=payload.resolution_notes,
    )
    db.add(nc)
    db.commit()
    db.refresh(nc)
    return nc


@router.patch("/non-conformances/{nc_id}")
def update_non_conformance(nc_id: int, payload: NonConformanceUpdate, db: Session = Depends(get_db)):
    nc = db.query(NonConformance).filter(NonConformance.id == nc_id).first()
    if not nc:
        raise HTTPException(status_code=404, detail="Non Conformance not found")
    if payload.status:
        nc.status = payload.status
    if payload.resolution_notes is not None:
        nc.resolution_notes = payload.resolution_notes
    if payload.disposition:
        nc.disposition = payload.disposition
    db.commit()
    db.refresh(nc)
    return nc


# =========================================================================
# Quality Actions (CAPA)
# =========================================================================
@router.get("/actions")
def list_actions(db: Session = Depends(get_db)):
    return db.query(QualityAction).order_by(QualityAction.id.desc()).all()


@router.post("/actions", status_code=status.HTTP_201_CREATED)
def create_action(payload: QualityActionCreate, db: Session = Depends(get_db)):
    count = db.query(QualityAction).count()
    new_no = f"CAPA-2026-{str(count + 11).zfill(4)}"
    action = QualityAction(
        action_no=new_no,
        action_type=payload.action_type,
        nc_reference=payload.nc_reference,
        root_cause=payload.root_cause,
        action_plan=payload.action_plan,
        assigned_to=payload.assigned_to,
        target_date=payload.target_date,
        status=payload.status,
    )
    db.add(action)
    db.commit()
    db.refresh(action)
    return action


# =========================================================================
# Quality Reviews
# =========================================================================
@router.get("/reviews")
def list_reviews(db: Session = Depends(get_db)):
    return db.query(QualityReview).order_by(QualityReview.id.desc()).all()


@router.post("/reviews", status_code=status.HTTP_201_CREATED)
def create_review(payload: QualityReviewCreate, db: Session = Depends(get_db)):
    count = db.query(QualityReview).count()
    new_no = f"QR-2026-{str(count + 1).zfill(3)}"
    qr = QualityReview(
        review_no=new_no,
        review_title=payload.review_title,
        review_date=payload.review_date or date.today(),
        chairperson=payload.chairperson,
        objective_score=payload.objective_score,
        status=payload.status,
        summary=payload.summary,
    )
    db.add(qr)
    db.commit()
    db.refresh(qr)
    return qr


# =========================================================================
# Quality Goals
# =========================================================================
@router.get("/goals")
def list_goals(db: Session = Depends(get_db)):
    return db.query(QualityGoal).order_by(QualityGoal.id.asc()).all()


@router.post("/goals", status_code=status.HTTP_201_CREATED)
def create_goal(payload: QualityGoalCreate, db: Session = Depends(get_db)):
    count = db.query(QualityGoal).count()
    new_no = f"QG-2026-{str(count + 1).zfill(3)}"
    goal = QualityGoal(
        goal_code=new_no,
        title=payload.title,
        metric_name=payload.metric_name,
        target_value=payload.target_value,
        actual_value=payload.actual_value,
        progress_pct=payload.progress_pct,
        status=payload.status,
        period=payload.period,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return goal


# =========================================================================
# Quality Feedbacks
# =========================================================================
@router.get("/feedbacks")
def list_feedbacks(db: Session = Depends(get_db)):
    return db.query(QualityFeedback).order_by(QualityFeedback.id.desc()).all()


@router.post("/feedbacks", status_code=status.HTTP_201_CREATED)
def create_feedback(payload: QualityFeedbackCreate, db: Session = Depends(get_db)):
    count = db.query(QualityFeedback).count()
    new_no = f"QF-2026-{str(count + 101).zfill(4)}"
    fb = QualityFeedback(
        feedback_no=new_no,
        customer_name=payload.customer_name,
        feedback_type=payload.feedback_type,
        rating=payload.rating,
        comments=payload.comments,
        status=payload.status,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return fb


# =========================================================================
# Seed Demo Data Function
# =========================================================================
def seed_quality_demo_if_empty(db: Session) -> None:
    if db.query(QualityInspection).count() > 0:
        return

    # 1. Inspection Templates
    templates = [
        QualityInspectionTemplate(
            template_code="QIT-FAB-001",
            template_name="Woven Grey Fabric Standard Inspection",
            item_category="Fabric",
            parameters_json=json.dumps([
                {"parameter": "GSM (Grams per sq meter)", "min_val": "140", "max_val": "150", "unit": "g/m²"},
                {"parameter": "Tensile Strength (Warp)", "min_val": "450", "max_val": "550", "unit": "N"},
                {"parameter": "Tensile Strength (Weft)", "min_val": "350", "max_val": "450", "unit": "N"},
                {"parameter": "Moisture Regain %", "min_val": "7.0", "max_val": "8.5", "unit": "%"},
                {"parameter": "Weave Bow & Skewness", "min_val": "0.0", "max_val": "2.0", "unit": "%"},
            ]),
        ),
        QualityInspectionTemplate(
            template_code="QIT-YARN-002",
            template_name="100% Combed Ring Spun Yarn Inspection",
            item_category="Yarn",
            parameters_json=json.dumps([
                {"parameter": "Yarn Count (Ne)", "min_val": "39.5", "max_val": "40.5", "unit": "Ne"},
                {"parameter": "CSP (Count Strength Product)", "min_val": "2800", "max_val": "3200", "unit": "CSP"},
                {"parameter": "Unevenness (U %)", "min_val": "8.5", "max_val": "10.5", "unit": "%"},
                {"parameter": "Imperfections (-50% Thin)", "min_val": "0", "max_val": "15", "unit": "/km"},
                {"parameter": "Moisture %", "min_val": "6.5", "max_val": "8.0", "unit": "%"},
            ]),
        ),
    ]
    db.add_all(templates)
    db.flush()

    # 2. Sample Inspections
    inspections = [
        QualityInspection(
            inspection_no="QI-2026-0101",
            inspection_type="Incoming",
            item_code="YRN-COT-40S",
            item_name="100% Cotton Ring Spun Combed Yarn 40s",
            batch_no="LOT-9921",
            sample_size=20,
            inspected_by="Muhammad Tariq (QA Senior)",
            inspection_date=date(2026, 11, 4),
            parameters_json=json.dumps([
                {"name": "Yarn Count (Ne)", "specification": "40 ± 0.5 Ne", "min_value": 39.5, "max_value": 40.5, "reading": 40.1, "status": "Pass"},
                {"name": "CSP Strength", "specification": "Min 2800", "min_value": 2800, "max_value": 3200, "reading": 2940, "status": "Pass"},
                {"name": "Moisture %", "specification": "7.0 - 8.5%", "min_value": 7.0, "max_value": 8.5, "reading": 7.6, "status": "Pass"},
                {"name": "Twist Multiplier (TM)", "specification": "3.8 - 4.1", "min_value": 3.8, "max_value": 4.1, "reading": 3.92, "status": "Pass"},
            ]),
            status="Accepted",
            remarks="Excellent fiber consistency and tensile strength. Cleared for Weaving Shed Unit 2.",
        ),
        QualityInspection(
            inspection_no="QI-2026-0102",
            inspection_type="In-Process",
            item_code="FAB-GRY-120",
            item_name="100% Cotton Plain Weave Greige Fabric 60x60",
            batch_no="LOT-9925",
            sample_size=50,
            inspected_by="Usman Ali (Loom QC Inspector)",
            inspection_date=date(2026, 11, 5),
            parameters_json=json.dumps([
                {"name": "GSM", "specification": "145 ± 5 g/m²", "min_value": 140, "max_value": 150, "reading": 146.2, "status": "Pass"},
                {"name": "EPI (Ends Per Inch)", "specification": "60 ± 1", "min_value": 59, "max_value": 61, "reading": 60, "status": "Pass"},
                {"name": "PPI (Picks Per Inch)", "specification": "60 ± 1", "min_value": 59, "max_value": 61, "reading": 60, "status": "Pass"},
                {"name": "Weft Bar / Stop Marks", "specification": "Zero Tolerance", "min_value": 0, "max_value": 0, "reading": 0, "status": "Pass"},
            ]),
            status="Accepted",
            remarks="Weaving quality meets Grade-A export threshold.",
        ),
        QualityInspection(
            inspection_no="QI-2026-0103",
            inspection_type="Final Delivery",
            item_code="DYE-TWL-240",
            item_name="Reactive Dyed Cotton Twill Fabric Navy Blue",
            batch_no="LOT-9884",
            sample_size=30,
            inspected_by="Fatima Zahra (Textile Chemist)",
            inspection_date=date(2026, 11, 6),
            parameters_json=json.dumps([
                {"name": "Color Fastness to Washing", "specification": "Grade 4-5", "min_value": 4, "max_value": 5, "reading": 4.5, "status": "Pass"},
                {"name": "Color Fastness to Rubbing (Dry)", "specification": "Grade 4", "min_value": 4, "max_value": 5, "reading": 4, "status": "Pass"},
                {"name": "Delta-E Shade Variation", "specification": "< 0.8 dE", "min_value": 0, "max_value": 0.8, "reading": 1.15, "status": "Fail"},
                {"name": "Dimensional Stability %", "specification": "Max ± 3%", "min_value": -3, "max_value": 3, "reading": -1.8, "status": "Pass"},
            ]),
            status="Quarantined",
            remarks="Delta-E shade variance slightly elevated (1.15 vs 0.8 max allowed). Quarantined for Lab Spectrophotometer re-testing.",
        ),
    ]
    db.add_all(inspections)

    # 3. Non Conformances
    ncs = [
        NonConformance(
            nc_code="NCR-2026-0501",
            title="Slight Delta-E shade shift in Batch 9884 (Navy Blue)",
            defect_type="Shade Variation",
            severity="Major",
            department="Dyeing & Finishing Unit",
            batch_no="LOT-9884",
            disposition="Concession",
            reported_by="Fatima Zahra",
            status="Investigating",
            resolution_notes="Spectrophotometer scan submitted to Nexa Retail technical team for acceptable delta approval.",
        ),
        NonConformance(
            nc_code="NCR-2026-0502",
            title="Loom #14 Drop Wire Warp Breakage Rate",
            defect_type="Mechanical Defect",
            severity="Minor",
            department="Weaving Shed 1",
            batch_no="LOT-9912",
            disposition="Rework",
            reported_by="Usman Ali",
            status="Closed",
            resolution_notes="Heald wire readjusted and drop pin contact cleaned. Defect rate restored to normal.",
        ),
    ]
    db.add_all(ncs)

    # 4. Quality Actions
    actions = [
        QualityAction(
            action_no="CAPA-2026-0011",
            action_type="Corrective",
            nc_reference="NCR-2026-0501",
            root_cause="Dye liquor dosing pump pressure variation during temperature ramp at 60°C.",
            action_plan="Recalibrate automated dosing solenoid valve and replace inline metering filter.",
            assigned_to="Engr. Bilal Sheikh",
            target_date=date(2026, 11, 15),
            status="In Progress",
        ),
        QualityAction(
            action_no="CAPA-2026-0012",
            action_type="Preventive",
            nc_reference="NCR-2026-0502",
            root_cause="Lint accumulation in reed air suction channel.",
            action_plan="Introduce bi-weekly compressed air pulse cleaning for all Toyota JAT-910 airjet looms.",
            assigned_to="Maintenance Head",
            target_date=date(2026, 11, 20),
            status="Planned",
        ),
    ]
    db.add_all(actions)

    # 5. Quality Reviews
    reviews = [
        QualityReview(
            review_no="QR-2026-001",
            review_title="Q3 2026 Executive Quality Management Review",
            review_date=date(2026, 10, 15),
            chairperson="Chief Executive Officer",
            objective_score=94,
            status="Completed",
            summary="Al-Rahim Group of Companies achieved 98.4% first-pass yield in Q3. Zero export claims recorded across domestic and European shipments.",
        )
    ]
    db.add_all(reviews)

    # 6. Quality Goals
    goals = [
        QualityGoal(
            goal_code="QG-2026-001",
            title="First-Pass Quality Yield Target",
            metric_name="FPY %",
            target_value="98.5%",
            actual_value="98.4%",
            progress_pct=98,
            status="On Track",
            period="Q4 2026",
        ),
        QualityGoal(
            goal_code="QG-2026-002",
            title="Customer Rejection Rate Reduction",
            metric_name="Rejection %",
            target_value="< 0.5%",
            actual_value="0.32%",
            progress_pct=100,
            status="Achieved",
            period="FY 2026-27",
        ),
        QualityGoal(
            goal_code="QG-2026-003",
            title="Loom Inspection Automated Logging",
            metric_name="Looms Online",
            target_value="100%",
            actual_value="85%",
            progress_pct=85,
            status="On Track",
            period="Q4 2026",
        ),
    ]
    db.add_all(goals)

    # 7. Quality Feedbacks
    feedbacks = [
        QualityFeedback(
            feedback_no="QF-2026-0101",
            customer_name="Nexa Retail Group",
            feedback_type="Commendation",
            rating=5,
            comments="Fabric hand-feel and shrinkage after 5 industrial washes was under 1.5%. Exceeded our benchmark.",
            status="Resolved",
        ),
        QualityFeedback(
            feedback_no="QF-2026-0102",
            customer_name="Alpine Components Ltd.",
            feedback_type="Suggestion",
            rating=4,
            comments="Requested batch test certificates (COA) to be downloadable with QR code on roll packaging.",
            status="Investigating",
        ),
    ]
    db.add_all(feedbacks)

    db.commit()

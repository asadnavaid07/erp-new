from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.procurement.database import get_procurement_db
from app.procurement.models import (
    ARGApprovalAction,
    ARGApprovalDelegation,
    ARGApprovalFile,
    ARGApprovalWorkflow,
    ARGApprovalWorkflowStage,
    ARGComparativeStatement,
    ARGComparativeStatementItem,
    ARGProcurementAuditEvent,
    ARGProcurementException,
    ARGProcurementSettings,
    ARGPurchaseCategory,
    ARGVendorDueDiligence,
)
from app.procurement.schemas import (
    AdminReviewRequest,
    ApiResponse,
    ApprovalActionResponse,
    ApprovalDelegationCreate,
    ApprovalDelegationResponse,
    ApprovalStageActionRequest,
    AssetRegistrationRequest,
    AssetRegistrationResponse,
    AuditEventResponse,
    ComparativeStatementCreate,
    ComparativeStatementResponse,
    ComplianceSummaryResponse,
    ProcurementLifecycleDossier,
    GoodsReceiptCreateRequest,
    GoodsReceiptResponse,
    PaymentReleaseRequest,
    PaymentReleaseResponse,
    ProcurementExceptionAction,
    ProcurementExceptionCreate,
    ProcurementExceptionResponse,
    ProcurementSettingsResponse,
    ProcurementSettingsUpdate,
    PurchaseCategoryCreate,
    PurchaseCategoryResponse,
    PurchaseOrderActionRequest,
    PurchaseOrderCreateRequest,
    PurchaseOrderResponse,
    RequisitionCreateRequest,
    RequisitionResubmitRequest,
    RequisitionResponse,
    ServiceCompletionCreateRequest,
    ServiceCompletionResponse,
    SoDCheckRequest,
    SoDCheckResponse,
    StockLedgerEntryResponse,
    StockPostingRequest,
    ThreeWayMatchCreateRequest,
    ThreeWayMatchResponse,
    VendorDueDiligenceResponse,
    VendorRegistrationRequest,
    VendorVerificationAction,
    VisualStepItem,
    WorkflowResponse,
)
from app.procurement.services import (
    PROCUREMENT_ROLES_MATRIX,
    create_approval_delegation,
    create_comparative_statement,
    create_goods_receipt,
    create_procurement_exception,
    create_purchase_order,
    create_purchase_requisition,
    create_service_completion,
    execute_approval_stage_action,
    execute_purchase_order_action,
    get_comparative_statement,
    get_file_workflow_steps,
    get_compliance_summary,
    get_goods_receipt,
    get_procurement_lifecycle_dossier,
    get_purchase_order,
    get_service_completion,
    get_three_way_match,
    list_approval_delegations,
    list_comparative_statements,
    list_goods_receipts,
    list_pending_approvals,
    list_procurement_assets,
    list_procurement_exceptions,
    list_procurement_stock_entries,
    list_purchase_orders,
    list_service_completions,
    list_three_way_matches,
    log_audit_event,
    perform_three_way_match,
    post_stock_ledger_entry,
    process_admin_review,
    register_capital_asset_from_procurement,
    register_vendor_due_diligence,
    release_procurement_payment,
    resubmit_purchase_requisition,
    review_procurement_exception,
    validate_segregation_of_duties,
    verify_vendor_due_diligence,
)
from app.services.email_notification import dispatch_workflow_notification_async

router = APIRouter(prefix="/api/procurement", tags=["ARG Procurement Module"])


@router.get("/notifications/test-email")
def trigger_test_email():
    """
    Sends a test professional notification to the configured Gmail recipient (anwarajiya254@gmail.com).
    """
    dispatch_workflow_notification_async(
        event_title="System Verification - Gmail Integration Active",
        target_role="Corporate Procurement System Admin",
        file_number="SYS-NOTIF-TEST",
        stage_name="Verification Stage",
        priority="Standard",
        department="Information Technology",
        requester_name="ARG ERP Automated System",
        business_purpose="Testing end-to-end SMTP mail transmission to verify role-based alert delivery.",
        estimated_amount=150000.0,
        officer_comments="Gmail SMTP service successfully configured and running with background worker dispatch."
    )
    return {
        "success": True,
        "message": "Test notification email dispatched to anwarajiya254@gmail.com"
    }


# ==========================================
# PHASE 1: FOUNDATION & SETTINGS ENDPOINTS
# ==========================================

@router.get("/health")
def procurement_health(db: Session = Depends(get_procurement_db)):
    """Verifies that the Procurement module and PostgreSQL database connection are active."""
    settings = db.query(ARGProcurementSettings).first()
    categories_count = db.query(ARGPurchaseCategory).count()
    vendors_count = db.query(ARGVendorDueDiligence).count()
    requisitions_count = db.query(ARGApprovalFile).count()
    return {
        "status": "healthy",
        "module": "ARG Procurement Module (Phase 1, 2, & 3 Active)",
        "database": "PostgreSQL 16 (schema: procurement)",
        "settings_configured": settings is not None,
        "active_categories": categories_count,
        "registered_vendors": vendors_count,
        "total_requisitions": requisitions_count
    }


@router.get("/settings", response_model=ApiResponse[ProcurementSettingsResponse])
def get_procurement_settings(db: Session = Depends(get_procurement_db)):
    """Fetches the global procurement configuration (SOP rules, minimum quotes, retention, SLAs)."""
    settings = db.query(ARGProcurementSettings).first()
    if not settings:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Procurement settings not found. Please initialize settings."
        )
    return ApiResponse(
        success=True,
        data=ProcurementSettingsResponse.model_validate(settings),
        message="Procurement settings retrieved successfully."
    )


@router.put("/settings", response_model=ApiResponse[ProcurementSettingsResponse])
def update_procurement_settings(
    payload: ProcurementSettingsUpdate,
    user_name: str = Query(default="System Administrator"),
    user_role: str = Query(default="ADMIN"),
    db: Session = Depends(get_procurement_db)
):
    """Updates procurement parameters and records an immutable audit log."""
    settings = db.query(ARGProcurementSettings).first()
    if not settings:
        raise HTTPException(status_code=404, detail="Settings not found")

    prev_state = {
        "min_quotations_required": settings.min_quotations_required,
        "require_market_benchmark": settings.require_market_benchmark,
        "allow_emergency_procurement": settings.allow_emergency_procurement,
        "allow_single_source": settings.allow_single_source,
        "default_approval_sla_hours": settings.default_approval_sla_hours,
        "doc_retention_years": settings.doc_retention_years
    }

    update_data = payload.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        setattr(settings, field, val)

    db.commit()
    db.refresh(settings)

    new_state = {k: getattr(settings, k) for k in prev_state.keys()}

    log_audit_event(
        db=db,
        company=settings.company,
        reference_doctype="ARG Procurement Settings",
        reference_document=f"SETTINGS-{settings.id}",
        event_type="SETTINGS_UPDATED",
        user_name=user_name,
        user_role=user_role,
        previous_state=prev_state,
        new_state=new_state,
        remarks=f"Procurement settings updated by {user_name} ({user_role})"
    )

    return ApiResponse(
        success=True,
        data=ProcurementSettingsResponse.model_validate(settings),
        message="Procurement settings updated successfully."
    )


@router.get("/categories", response_model=ApiResponse[List[PurchaseCategoryResponse]])
def get_purchase_categories(
    active_only: bool = Query(default=True),
    db: Session = Depends(get_procurement_db)
):
    """Lists purchase categories configured for the organization."""
    query = db.query(ARGPurchaseCategory)
    if active_only:
        query = query.filter(ARGPurchaseCategory.is_active == True)
    categories = query.order_by(ARGPurchaseCategory.id.asc()).all()

    return ApiResponse(
        success=True,
        data=[PurchaseCategoryResponse.model_validate(c) for c in categories],
        message=f"Found {len(categories)} categories."
    )


@router.post("/categories", response_model=ApiResponse[PurchaseCategoryResponse])
def create_purchase_category(
    payload: PurchaseCategoryCreate,
    user_name: str = Query(default="System Administrator"),
    user_role: str = Query(default="ADMIN"),
    db: Session = Depends(get_procurement_db)
):
    """Creates a new purchase category with audit trail."""
    existing = db.query(ARGPurchaseCategory).filter(
        (ARGPurchaseCategory.category_name == payload.category_name) |
        (ARGPurchaseCategory.category_code == payload.category_code)
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Category with name '{payload.category_name}' or code '{payload.category_code}' already exists."
        )

    cat = ARGPurchaseCategory(**payload.model_dump())
    db.add(cat)
    db.commit()
    db.refresh(cat)

    log_audit_event(
        db=db,
        company="Al-Rahim Group of Companies",
        reference_doctype="ARG Purchase Category",
        reference_document=cat.category_code,
        event_type="CATEGORY_CREATED",
        user_name=user_name,
        user_role=user_role,
        new_state=payload.model_dump(),
        remarks=f"Category '{cat.category_name}' created."
    )

    return ApiResponse(
        success=True,
        data=PurchaseCategoryResponse.model_validate(cat),
        message=f"Category '{cat.category_name}' created successfully."
    )


@router.post("/validate-sod", response_model=ApiResponse[SoDCheckResponse])
def check_segregation_of_duties(payload: SoDCheckRequest):
    """Validates Segregation of Duties per ARG-SOP-PRC-001 Clause 4.1."""
    result = validate_segregation_of_duties(
        requester_user_id=payload.requester_user_id,
        approver_user_id=payload.approver_user_id,
        payment_releaser_user_id=payload.payment_releaser_user_id
    )
    return ApiResponse(
        success=result.is_compliant,
        data=result,
        message=result.message
    )


@router.get("/roles-matrix", response_model=ApiResponse[List[dict]])
def get_roles_matrix():
    """Returns the Procurement Role & Permission Matrix based on SOP Clause 4.1."""
    return ApiResponse(
        success=True,
        data=PROCUREMENT_ROLES_MATRIX,
        message="Procurement role & permission matrix retrieved."
    )


@router.get("/audit-events", response_model=ApiResponse[List[AuditEventResponse]])
def get_audit_events(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_procurement_db)
):
    """Retrieves recent audit events for accountability and compliance."""
    events = db.query(ARGProcurementAuditEvent).order_by(
        ARGProcurementAuditEvent.timestamp.desc()
    ).limit(limit).all()

    return ApiResponse(
        success=True,
        data=[AuditEventResponse.model_validate(e) for e in events],
        message=f"Retrieved {len(events)} audit events."
    )


# ==============================================================
# PHASE 2: VENDOR MANAGEMENT & DUE DILIGENCE ENDPOINTS (Clause 6)
# ==============================================================

@router.get("/vendors", response_model=ApiResponse[List[VendorDueDiligenceResponse]])
def list_vendors(
    status_filter: Optional[str] = Query(default=None),
    db: Session = Depends(get_procurement_db)
):
    """Lists all vendors with their KYC Due Diligence and Bank Verification status."""
    query = db.query(ARGVendorDueDiligence).options(
        joinedload(ARGVendorDueDiligence.bank_verifications),
        joinedload(ARGVendorDueDiligence.documents)
    )
    if status_filter:
        query = query.filter(ARGVendorDueDiligence.verification_status == status_filter)

    records = query.order_by(ARGVendorDueDiligence.id.desc()).all()
    return ApiResponse(
        success=True,
        data=[VendorDueDiligenceResponse.model_validate(r) for r in records],
        message=f"Found {len(records)} vendors."
    )


@router.get("/vendors/{vendor_id}", response_model=ApiResponse[VendorDueDiligenceResponse])
def get_vendor(vendor_id: int, db: Session = Depends(get_procurement_db)):
    """Retrieves detailed KYC Due Diligence profile for a specific vendor."""
    vdd = db.query(ARGVendorDueDiligence).options(
        joinedload(ARGVendorDueDiligence.bank_verifications),
        joinedload(ARGVendorDueDiligence.documents)
    ).filter(ARGVendorDueDiligence.id == vendor_id).first()

    if not vdd:
        raise HTTPException(status_code=404, detail="Vendor not found")

    return ApiResponse(
        success=True,
        data=VendorDueDiligenceResponse.model_validate(vdd),
        message="Vendor details retrieved."
    )


@router.post("/vendors", response_model=ApiResponse[VendorDueDiligenceResponse])
def register_vendor(
    payload: VendorRegistrationRequest,
    registered_by_name: str = Query(default="Procurement Officer"),
    db: Session = Depends(get_procurement_db)
):
    """Registers a new vendor with full KYC & Bank verification per ARG-SOP-PRC-001 Clause 6."""
    try:
        vdd = register_vendor_due_diligence(
            db=db,
            payload=payload,
            registered_by_name=registered_by_name
        )
        return ApiResponse(
            success=True,
            data=VendorDueDiligenceResponse.model_validate(vdd),
            message=f"Vendor '{vdd.supplier_name}' registered successfully under {vdd.due_diligence_number}."
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/vendors/{vendor_id}/verify", response_model=ApiResponse[VendorDueDiligenceResponse])
def verify_vendor(
    vendor_id: int,
    payload: VendorVerificationAction,
    db: Session = Depends(get_procurement_db)
):
    """
    Verifies, Rejects, or Suspends vendor per ARG-SOP-PRC-001 Clauses 6.2 & 6.3.
    Enforces that Bank Account Title matches Legal Name before approval.
    """
    try:
        vdd = verify_vendor_due_diligence(
            db=db,
            vendor_dd_id=vendor_id,
            action_payload=payload
        )
        return ApiResponse(
            success=True,
            data=VendorDueDiligenceResponse.model_validate(vdd),
            message=f"Vendor {vdd.due_diligence_number} status updated to {vdd.verification_status}."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")


# =========================================================================
# PHASE 3: REQUISITIONS & ADMIN REVIEW ENDPOINTS (SOP Clauses 5 & 8)
# =========================================================================

@router.get("/requisitions", response_model=ApiResponse[List[RequisitionResponse]])
def list_requisitions(
    department: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None),
    stage_filter: Optional[str] = Query(default=None),
    db: Session = Depends(get_procurement_db)
):
    """Lists purchase requisitions (Forms 1 & 2) across ARG departments."""
    query = db.query(ARGApprovalFile).options(
        joinedload(ARGApprovalFile.actions),
        joinedload(ARGApprovalFile.documents)
    )
    if department:
        query = query.filter(ARGApprovalFile.department == department)
    if status_filter:
        query = query.filter(ARGApprovalFile.approval_status == status_filter)
    if stage_filter:
        query = query.filter(ARGApprovalFile.current_stage == stage_filter)

    records = query.order_by(ARGApprovalFile.id.desc()).all()
    return ApiResponse(
        success=True,
        data=[RequisitionResponse.model_validate(r) for r in records],
        message=f"Found {len(records)} requisitions."
    )


@router.get("/requisitions/{file_id}", response_model=ApiResponse[RequisitionResponse])
def get_requisition(file_id: int, db: Session = Depends(get_procurement_db)):
    """Retrieves single requisition file with full particulars and approval action history."""
    file = db.query(ARGApprovalFile).options(
        joinedload(ARGApprovalFile.actions),
        joinedload(ARGApprovalFile.documents)
    ).filter(ARGApprovalFile.id == file_id).first()

    if not file:
        raise HTTPException(status_code=404, detail="Requisition not found")

    return ApiResponse(
        success=True,
        data=RequisitionResponse.model_validate(file),
        message="Requisition retrieved successfully."
    )


@router.post("/requisitions", response_model=ApiResponse[RequisitionResponse])
def create_requisition(
    payload: RequisitionCreateRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Creates/submits a purchase requisition on Form 1 per ARG-SOP-PRC-001 Clause 5.2.
    """
    try:
        req = create_purchase_requisition(db=db, payload=payload)

        # Dispatch async notification to HOD & Admin Officer
        try:
            dispatch_workflow_notification_async(
                event_title="New Purchase Request Submitted (Form 1)",
                target_role="Department Head & Admin Officer",
                file_number=req.file_number,
                stage_name=req.current_stage or "Stage 1: Demand Raised",
                priority=req.priority or "Standard",
                department=req.department,
                requester_name=req.requester_name,
                business_purpose=req.business_purpose or req.remarks or "Material Demand",
                estimated_amount=float(req.estimated_amount) if req.estimated_amount else None,
                officer_comments=req.remarks
            )
        except Exception:
            pass

        return ApiResponse(
            success=True,
            data=RequisitionResponse.model_validate(req),
            message=f"Requisition {req.file_number} created successfully and forwarded to Admin (Stage 2)."
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/requisitions/{file_id}/admin-review", response_model=ApiResponse[RequisitionResponse])
def review_requisition_by_admin(
    file_id: int,
    payload: AdminReviewRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Executes Stage 2 Admin Verification on Form 2 per ARG-SOP-PRC-001 Clause 8.2 & Form 2.
    """
    try:
        updated_file = process_admin_review(
            db=db,
            file_id=file_id,
            payload=payload
        )

        # Dispatch async notification based on Admin Decision
        try:
            if payload.decision == "APPROVED":
                dispatch_workflow_notification_async(
                    event_title="Admin Gatekeeping Cleared (Form 2) - Sourcing Required",
                    target_role="Procurement Officer (Sourcing)",
                    file_number=updated_file.file_number,
                    stage_name=updated_file.current_stage or "Stage 3: Procurement Sourcing",
                    priority=updated_file.priority or "Standard",
                    department=updated_file.department,
                    requester_name=updated_file.requester_name,
                    business_purpose=updated_file.business_purpose or "Material Demand",
                    estimated_amount=float(updated_file.estimated_amount) if updated_file.estimated_amount else None,
                    officer_comments=payload.verification_comments
                )
            else:
                dispatch_workflow_notification_async(
                    event_title=f"Purchase Request {payload.decision} by Admin",
                    target_role="Requesting Employee",
                    file_number=updated_file.file_number,
                    stage_name=updated_file.current_stage or f"Stage 1: {payload.decision}",
                    priority=updated_file.priority or "Standard",
                    department=updated_file.department,
                    requester_name=updated_file.requester_name,
                    business_purpose=updated_file.business_purpose or "Material Demand",
                    estimated_amount=float(updated_file.estimated_amount) if updated_file.estimated_amount else None,
                    officer_comments=payload.verification_comments or payload.return_reason
                )
        except Exception:
            pass

        return ApiResponse(
            success=True,
            data=RequisitionResponse.model_validate(updated_file),
            message=f"Stage 2 Admin review completed for {updated_file.file_number}: {payload.decision}."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")


@router.post("/requisitions/{file_id}/resubmit", response_model=ApiResponse[RequisitionResponse])
def resubmit_requisition_by_employee(
    file_id: int,
    payload: RequisitionResubmitRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Resubmits a returned requisition back to Stage 1 HOD review with updated specifications.
    """
    try:
        updated_file = resubmit_purchase_requisition(
            db=db,
            file_id=file_id,
            payload=payload
        )

        try:
            dispatch_workflow_notification_async(
                event_title="Purchase Request Resubmitted by Employee",
                target_role="Department Head (Stage 1 Endorsement)",
                file_number=updated_file.file_number,
                stage_name=updated_file.current_stage or "Stage 1: HOD Review",
                priority=updated_file.priority or "Standard",
                department=updated_file.department,
                requester_name=updated_file.requester_name,
                business_purpose=updated_file.business_purpose or "Material Demand",
                estimated_amount=float(updated_file.estimated_amount) if updated_file.estimated_amount else None,
                officer_comments=f"Revision notes: {payload.justification_notes or 'Specifications updated per feedback'}"
            )
        except Exception:
            pass

        return ApiResponse(
            success=True,
            data=RequisitionResponse.model_validate(updated_file),
            message=f"Requisition {updated_file.file_number} resubmitted to Department Head for Stage 1 endorsement."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")


# ==============================================================
# PHASE 4: APPROVAL ENGINE & BIDIRECTIONAL ROUTING ENDPOINTS
# ==============================================================

@router.get("/approvals/pending", response_model=ApiResponse[List[RequisitionResponse]])
def get_pending_approvals(
    stage: Optional[str] = Query(default=None, description="Optional filter by stage"),
    db: Session = Depends(get_procurement_db)
):
    """
    Returns requisitions in pending approval status waiting for an approver's action.
    """
    files = list_pending_approvals(db=db, stage_filter=stage)
    return ApiResponse(
        success=True,
        data=[RequisitionResponse.model_validate(f) for f in files],
        message=f"Retrieved {len(files)} files pending approval."
    )


@router.post("/approvals/{file_id}/action", response_model=ApiResponse[RequisitionResponse])
def act_on_approval(
    file_id: int,
    payload: ApprovalStageActionRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Executes an action (APPROVE, RETURN, REJECT) on an approval file per ARG-SOP-PRC-001 Section 8.
    Enforces Segregation of Duties (Clause 4.1) and Delegation checks (Clause 8.3).
    """
    try:
        updated_file = execute_approval_stage_action(
            db=db,
            file_id=file_id,
            payload=payload
        )

        # Dispatch async role-based notification based on action & next stage
        try:
            target_role = "Next Approver"
            event_title = f"Workflow Action: {payload.action}"
            cur_stage = (updated_file.current_stage or "").lower()

            if payload.action == "APPROVE":
                if "stage 5" in cur_stage:
                    target_role = "Group CEO (Executive Sign-Off)"
                    event_title = "CFO Clearance Completed (Stage 4) - CEO Final Sign-Off Required"
                elif "stage 6" in cur_stage or "stage 8" in cur_stage:
                    target_role = "Finance & Admin (PO Release)"
                    event_title = "Executive Board Sign-Off Granted (Stage 5) - Ready for PO Release"
                elif "approved" in (updated_file.approval_status or "").lower() or "completed" in cur_stage:
                    target_role = "Procurement & Store Department"
                    event_title = "Requisition Fully Approved (Stage 9: Completed)"
                else:
                    target_role = updated_file.current_stage or "Next Approver"
                    event_title = f"Approval Stage Advanced: {updated_file.current_stage}"
            elif payload.action == "RETURN":
                target_role = "Requesting Employee & Department Head"
                event_title = f"Requisition Returned for Revision by {payload.approver_role or 'Approver'}"
            elif payload.action == "REJECT":
                target_role = "Requesting Employee"
                event_title = f"Requisition Rejected by {payload.approver_role or 'Approver'}"

            dispatch_workflow_notification_async(
                event_title=event_title,
                target_role=target_role,
                file_number=updated_file.file_number,
                stage_name=updated_file.current_stage or "In Review",
                priority=updated_file.priority or "Standard",
                department=updated_file.department,
                requester_name=updated_file.requester_name,
                business_purpose=updated_file.business_purpose or "Material Demand",
                estimated_amount=float(updated_file.estimated_amount) if updated_file.estimated_amount else None,
                officer_comments=payload.comments
            )
        except Exception:
            pass

        return ApiResponse(
            success=True,
            data=RequisitionResponse.model_validate(updated_file),
            message=f"Action '{payload.action}' executed successfully on {updated_file.file_number}. Moved to: {updated_file.current_stage}."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Approval action error: {str(e)}")


@router.get("/approvals/{file_id}/steps", response_model=ApiResponse[List[VisualStepItem]])
def get_approval_visual_steps(
    file_id: int,
    db: Session = Depends(get_procurement_db)
):
    """
    Returns the full 9-stage Bidirectional Workflow progress for visual representation.
    """
    try:
        steps = get_file_workflow_steps(db=db, file_id=file_id)
        return ApiResponse(
            success=True,
            data=steps,
            message=f"Visual steps calculated for file #{file_id}."
        )
    except ValueError as ve:
        raise HTTPException(status_code=404, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/approvals/{file_id}/actions", response_model=ApiResponse[List[ApprovalActionResponse]])
def get_approval_actions(
    file_id: int,
    db: Session = Depends(get_procurement_db)
):
    """
    Returns full chronological action log for an approval file.
    """
    actions = db.query(ARGApprovalAction).filter(
        ARGApprovalAction.approval_file_id == file_id
    ).order_by(ARGApprovalAction.id.asc()).all()

    return ApiResponse(
        success=True,
        data=[ApprovalActionResponse.model_validate(a) for a in actions],
        message=f"Found {len(actions)} actions."
    )


@router.get("/delegations", response_model=ApiResponse[List[ApprovalDelegationResponse]])
def get_delegations(
    is_active: Optional[bool] = Query(default=None),
    db: Session = Depends(get_procurement_db)
):
    """
    Lists approval delegations registered under ARG-SOP-PRC-001 Clause 8.3.
    """
    delegations = list_approval_delegations(db=db, is_active=is_active)
    return ApiResponse(
        success=True,
        data=[ApprovalDelegationResponse.model_validate(d) for d in delegations],
        message=f"Found {len(delegations)} delegations."
    )


@router.post("/delegations", response_model=ApiResponse[ApprovalDelegationResponse])
def create_delegation(
    payload: ApprovalDelegationCreate,
    db: Session = Depends(get_procurement_db)
):
    """
    Registers an official approval authority delegation (Clause 8.3).
    """
    try:
        delg = create_approval_delegation(db=db, payload=payload)
        return ApiResponse(
            success=True,
            data=ApprovalDelegationResponse.model_validate(delg),
            message=f"Delegation {delg.delegation_number} registered successfully."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/workflows", response_model=ApiResponse[List[WorkflowResponse]])
def get_workflows(db: Session = Depends(get_procurement_db)):
    """
    Retrieves active approval workflows with their sequence of stages.
    """
    workflows = db.query(ARGApprovalWorkflow).options(
        joinedload(ARGApprovalWorkflow.stages)
    ).filter(ARGApprovalWorkflow.is_active == True).all()

    return ApiResponse(
        success=True,
        data=[WorkflowResponse.model_validate(w) for w in workflows],
        message=f"Found {len(workflows)} active workflows."
    )


# ==============================================================
# PHASE 5: COMPARATIVE STATEMENTS & EXCEPTIONS ENDPOINTS (Form 3)
# ==============================================================

@router.get("/comparative-statements", response_model=ApiResponse[List[ComparativeStatementResponse]])
def get_comparative_statements(
    approval_file_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_procurement_db)
):
    """
    Lists Comparative Statements with evaluated supplier quotations and benchmark data.
    """
    statements = list_comparative_statements(db=db, approval_file_id=approval_file_id)
    return ApiResponse(
        success=True,
        data=[ComparativeStatementResponse.model_validate(cs) for cs in statements],
        message=f"Found {len(statements)} comparative statements."
    )


@router.post("/comparative-statements", response_model=ApiResponse[ComparativeStatementResponse])
def create_statement(
    payload: ComparativeStatementCreate,
    db: Session = Depends(get_procurement_db)
):
    """
    Creates an ARG Comparative Statement (Form 3). Enforces minimum 3 quotes rule (Clause 6.1)
    and lowest compliant bidder principle.
    """
    try:
        cs = create_comparative_statement(db=db, payload=payload)

        # Dispatch async notification to CFO
        try:
            file_num = f"CS-{cs.statement_number}"
            prio = "Standard"
            dept = cs.department or "Procurement"
            req_name = cs.prepared_by_name or "Procurement Officer"
            if cs.approval_file_id:
                rf = db.query(ARGApprovalFile).filter(ARGApprovalFile.id == cs.approval_file_id).first()
                if rf:
                    file_num = rf.file_number
                    prio = rf.priority or "Standard"
                    dept = rf.department
                    req_name = rf.requester_name

            dispatch_workflow_notification_async(
                event_title="Comparative Statement Prepared (Form 3) - CFO Scrutiny Required",
                target_role="Chief Financial Officer (CFO)",
                file_number=file_num,
                stage_name="Stage 4: CFO Financial Review",
                priority=prio,
                department=dept,
                requester_name=req_name,
                business_purpose=f"Recommended Supplier: {cs.recommended_supplier_name} | Benchmark: PKR {cs.market_benchmark_amount:,.2f}",
                estimated_amount=float(cs.market_benchmark_amount) if cs.market_benchmark_amount else None,
                officer_comments=cs.recommendation_justification
            )
        except Exception:
            pass

        return ApiResponse(
            success=True,
            data=ComparativeStatementResponse.model_validate(cs),
            message=f"Comparative Statement {cs.statement_number} created successfully."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Comparative statement error: {str(e)}")


@router.get("/comparative-statements/{cs_id}", response_model=ApiResponse[ComparativeStatementResponse])
def get_statement_details(
    cs_id: int,
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves a single Comparative Statement with complete itemized quotation comparisons.
    """
    cs = get_comparative_statement(db=db, cs_id=cs_id)
    if not cs:
        raise HTTPException(status_code=404, detail="Comparative statement not found")
    return ApiResponse(
        success=True,
        data=ComparativeStatementResponse.model_validate(cs),
        message="Comparative statement details retrieved successfully."
    )


@router.get("/exceptions", response_model=ApiResponse[List[ProcurementExceptionResponse]])
def get_procurement_exceptions(
    status_filter: Optional[str] = Query(default=None),
    db: Session = Depends(get_procurement_db)
):
    """
    Lists procurement exceptions (Single Source, Emergency Procurement, Fewer than 3 Quotes).
    """
    exceptions = list_procurement_exceptions(db=db, status_filter=status_filter)
    return ApiResponse(
        success=True,
        data=[ProcurementExceptionResponse.model_validate(e) for e in exceptions],
        message=f"Found {len(exceptions)} procurement exceptions."
    )


@router.post("/exceptions", response_model=ApiResponse[ProcurementExceptionResponse])
def submit_procurement_exception(
    payload: ProcurementExceptionCreate,
    db: Session = Depends(get_procurement_db)
):
    """
    Submits an official Procurement Exception request for single source or emergency cases.
    """
    try:
        exc = create_procurement_exception(db=db, payload=payload)
        return ApiResponse(
            success=True,
            data=ProcurementExceptionResponse.model_validate(exc),
            message=f"Procurement Exception {exc.exception_number} submitted successfully."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Exception submission error: {str(e)}")


@router.post("/exceptions/{exception_id}/action", response_model=ApiResponse[ProcurementExceptionResponse])
def act_on_exception(
    exception_id: int,
    payload: ProcurementExceptionAction,
    db: Session = Depends(get_procurement_db)
):
    """
    Approves or rejects a procurement exception request.
    """
    try:
        updated = review_procurement_exception(db=db, exception_id=exception_id, payload=payload)
        return ApiResponse(
            success=True,
            data=ProcurementExceptionResponse.model_validate(updated),
            message=f"Procurement Exception {updated.exception_number} {payload.action}d successfully."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Exception action error: {str(e)}")


# ==============================================================
# PHASE 6: PURCHASE ORDER MANAGEMENT ENDPOINTS
# ==============================================================

@router.get("/purchase-orders", response_model=ApiResponse[List[PurchaseOrderResponse]])
def get_purchase_orders(
    status_filter: Optional[str] = Query(default=None, description="Draft, Issued, Completed, Cancelled"),
    db: Session = Depends(get_procurement_db)
):
    """
    Lists all Purchase Orders with status progression, items, and supplier particulars.
    """
    orders = list_purchase_orders(db=db, status_filter=status_filter)
    return ApiResponse(
        success=True,
        data=orders,
        message=f"Retrieved {len(orders)} Purchase Orders."
    )


@router.post("/purchase-orders", response_model=ApiResponse[PurchaseOrderResponse])
def create_po(
    payload: PurchaseOrderCreateRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Creates an official Purchase Order in Draft status linked to ARG Approval File and Comparative Statement.
    """
    try:
        po = create_purchase_order(db=db, payload=payload)
        return ApiResponse(
            success=True,
            data=po,
            message=f"Purchase Order {po.po_number} created successfully in Draft status."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PO creation error: {str(e)}")


@router.get("/purchase-orders/{po_id}", response_model=ApiResponse[PurchaseOrderResponse])
def get_po_details(
    po_id: int,
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves a single Purchase Order with complete line items, delivery terms, and linked requisition.
    """
    po = get_purchase_order(db=db, po_id=po_id)
    if not po:
        raise HTTPException(status_code=404, detail=f"Purchase Order #{po_id} not found")
    return ApiResponse(
        success=True,
        data=po,
        message=f"Purchase Order {po.po_number} retrieved successfully."
    )


@router.post("/purchase-orders/{po_id}/action", response_model=ApiResponse[PurchaseOrderResponse])
def act_on_purchase_order(
    po_id: int,
    payload: PurchaseOrderActionRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Executes PO actions:
    - ISSUE: Validates Stage 8 PO Release Gate (Clause 8.4) and authorizes official issuance.
    - CANCEL: Cancels with mandatory reason.
    - AMEND: Tracks revisions and reason.
    """
    try:
        updated_po = execute_purchase_order_action(db=db, po_id=po_id, payload=payload)
        return ApiResponse(
            success=True,
            data=updated_po,
            message=f"Action '{payload.action}' executed successfully on {updated_po.po_number}. Status: {updated_po.status}."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PO action error: {str(e)}")


# ==========================================
# PHASE 7: GOODS RECEIPT & SERVICE COMPLETION
# ==========================================

@router.get("/goods-receipts", response_model=ApiResponse[List[GoodsReceiptResponse]])
def list_all_goods_receipts(
    po_id: Optional[int] = Query(None, description="Filter GRNs by Purchase Order ID"),
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves all Goods Receipt Notes (GRN Form 8).
    Can filter by Purchase Order.
    """
    receipts = list_goods_receipts(db=db, po_id=po_id)
    return ApiResponse(
        success=True,
        data=receipts,
        message=f"Retrieved {len(receipts)} Goods Receipt Notes."
    )


@router.post("/goods-receipts", response_model=ApiResponse[GoodsReceiptResponse], status_code=status.HTTP_201_CREATED)
def issue_goods_receipt(
    payload: GoodsReceiptCreateRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Issues official Goods Receipt Note (GRN Form 8).
    Enforces joint physical inspection, validates item quantities, and updates linked PO status.
    """
    try:
        grn = create_goods_receipt(db=db, payload=payload)
        return ApiResponse(
            success=True,
            data=grn,
            message=f"Goods Receipt Note {grn.grn_number} issued successfully. Status: {grn.status}."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Goods Receipt creation error: {str(e)}")


@router.get("/goods-receipts/{grn_id}", response_model=ApiResponse[GoodsReceiptResponse])
def get_grn_details(
    grn_id: int,
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves a single Goods Receipt Note with joint inspection checklist and items.
    """
    grn = get_goods_receipt(db=db, grn_id=grn_id)
    if not grn:
        raise HTTPException(status_code=404, detail=f"Goods Receipt Note #{grn_id} not found")
    return ApiResponse(
        success=True,
        data=grn,
        message=f"Goods Receipt Note {grn.grn_number} retrieved successfully."
    )


@router.get("/service-certificates", response_model=ApiResponse[List[ServiceCompletionResponse]])
def list_all_service_certificates(
    db: Session = Depends(get_procurement_db)
):
    """
    Lists all official ARG Service Completion Certificates.
    """
    certs = list_service_completions(db=db)
    return ApiResponse(
        success=True,
        data=certs,
        message=f"Retrieved {len(certs)} Service Completion Certificates."
    )


@router.post("/service-certificates", response_model=ApiResponse[ServiceCompletionResponse], status_code=status.HTTP_201_CREATED)
def issue_service_completion_certificate(
    payload: ServiceCompletionCreateRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Issues an official ARG Service Completion Certificate per SOP Clause 8.
    Confirms satisfactory delivery of services prior to invoice processing.
    """
    try:
        cert = create_service_completion(db=db, payload=payload)
        return ApiResponse(
            success=True,
            data=cert,
            message=f"Service Completion Certificate {cert.certificate_number} issued successfully."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Service Certificate creation error: {str(e)}")


@router.get("/service-certificates/{cert_id}", response_model=ApiResponse[ServiceCompletionResponse])
def get_service_certificate_details(
    cert_id: int,
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves a single Service Completion Certificate.
    """
    cert = get_service_completion(db=db, cert_id=cert_id)
    if not cert:
        raise HTTPException(status_code=404, detail=f"Service Completion Certificate #{cert_id} not found")
    return ApiResponse(
        success=True,
        data=cert,
        message=f"Certificate {cert.certificate_number} retrieved successfully."
    )


# ==========================================
# PHASE 8: THREE-WAY MATCH & PAYMENTS
# ==========================================

@router.get("/three-way-matches", response_model=ApiResponse[List[ThreeWayMatchResponse]])
def list_all_three_way_matches(
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves all Three-Way Match records and their variance statuses.
    """
    matches = list_three_way_matches(db=db)
    return ApiResponse(
        success=True,
        data=matches,
        message=f"Retrieved {len(matches)} Three-Way Match records."
    )


@router.post("/three-way-matches", response_model=ApiResponse[ThreeWayMatchResponse], status_code=status.HTTP_201_CREATED)
def verify_three_way_match(
    payload: ThreeWayMatchCreateRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Executes algorithmic Three-Way Match (Purchase Order <-> Receipt/SCC <-> Invoice).
    Evaluates quantity, rate, and tax tolerances, setting status to 'Matched' or 'Variance Detected'.
    """
    try:
        match_rec = perform_three_way_match(db=db, payload=payload)

        # Dispatch async notification for Three-Way Match completion
        try:
            dispatch_workflow_notification_async(
                event_title=f"Three-Way Match Verification Completed ({match_rec.match_status})",
                target_role="Chief Financial Officer (CFO) & Treasury",
                file_number=match_rec.match_number or f"PO-{payload.purchase_order_id}",
                stage_name="Stage 8: Invoice Verification & Payment Clearance",
                priority="Standard",
                department="Warehouse & Finance",
                requester_name="Automated 3-Way Match Verification Engine",
                business_purpose=f"PO vs GRN vs Supplier Invoice #{payload.supplier_invoice_number} | Total Billed: PKR {payload.invoice_total_amount:,.2f}",
                estimated_amount=float(payload.invoice_total_amount) if payload.invoice_total_amount else None,
                officer_comments=f"Variance Amount: PKR {match_rec.variance_amount:,.2f} | Result: {match_rec.match_status}"
            )
        except Exception:
            pass

        return ApiResponse(
            success=True,
            data=match_rec,
            message=f"Three-Way Match {match_rec.match_number} verified. Status: {match_rec.match_status}."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Three-Way Match error: {str(e)}")


@router.get("/three-way-matches/{match_id}", response_model=ApiResponse[ThreeWayMatchResponse])
def get_single_three_way_match(
    match_id: int,
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves full details of a Three-Way Match with itemized variances.
    """
    match_rec = get_three_way_match(db=db, match_id=match_id)
    if not match_rec:
        raise HTTPException(status_code=404, detail=f"Three-Way Match #{match_id} not found")
    return ApiResponse(
        success=True,
        data=match_rec,
        message=f"Three-Way Match {match_rec.match_number} retrieved successfully."
    )


@router.post("/payments/release", response_model=ApiResponse[PaymentReleaseResponse])
def release_payment(
    payload: PaymentReleaseRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Releases payment for a verified Purchase Invoice.
    Enforces SOP Clause 6.2 strict bank account title validation and three-way match authorization.
    """
    try:
        payment = release_procurement_payment(db=db, payload=payload)
        return ApiResponse(
            success=True,
            data=payment,
            message=payment.message
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Payment release error: {str(e)}")


# ==========================================
# PHASE 9: INVENTORY & ASSET INTEGRATION
# ==========================================

@router.get("/stock-ledger-entries", response_model=ApiResponse[List[StockLedgerEntryResponse]])
def get_stock_ledger_entries(
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves all inventory stock ledger postings triggered by procurement receipts.
    """
    entries = list_procurement_stock_entries(db=db)
    return ApiResponse(
        success=True,
        data=entries,
        message=f"Retrieved {len(entries)} Stock Ledger Entries."
    )


@router.post("/stock-ledger-entries", response_model=ApiResponse[StockLedgerEntryResponse], status_code=status.HTTP_201_CREATED)
def record_stock_ledger_entry(
    payload: StockPostingRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Posts stock addition to public.stock_ledger_entries on GRN acceptance.
    """
    try:
        entry = post_stock_ledger_entry(db=db, payload=payload)
        return ApiResponse(
            success=True,
            data=entry,
            message=f"Stock ledger entry posted for {entry.voucher_no} ({entry.actual_qty} units of {entry.item_code})."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Stock posting error: {str(e)}")


@router.get("/assets", response_model=ApiResponse[List[AssetRegistrationResponse]])
def get_procurement_assets(
    db: Session = Depends(get_procurement_db)
):
    """
    Retrieves capital fixed assets registered via the Procurement lifecycle.
    """
    assets = list_procurement_assets(db=db)
    return ApiResponse(
        success=True,
        data=assets,
        message=f"Retrieved {len(assets)} Fixed Assets."
    )


@router.post("/assets", response_model=ApiResponse[AssetRegistrationResponse], status_code=status.HTTP_201_CREATED)
def register_procurement_asset(
    payload: AssetRegistrationRequest,
    db: Session = Depends(get_procurement_db)
):
    """
    Registers capital equipment in public.assets upon delivery confirmation.
    """
    try:
        asset = register_capital_asset_from_procurement(db=db, payload=payload)
        return ApiResponse(
            success=True,
            data=asset,
            message=f"Capital Asset {asset.asset_code} registered successfully ({asset.asset_name})."
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Asset registration error: {str(e)}")


# ---------------------------------------------------------------------------
# Phase 10: Consolidated Audit Trail & P2P Lifecycle Compliance Endpoints
# ---------------------------------------------------------------------------

@router.get("/reports/lifecycle/{identifier}", response_model=ApiResponse[ProcurementLifecycleDossier])
def get_lifecycle_audit_dossier(
    identifier: str,
    db: Session = Depends(get_procurement_db)
):
    """
    Returns an end-to-end P2P audit trace for any requisition or purchase file
    spanning all 10 stages: Requisition, Admin Review, Approvals, Sourcing, PO, GRN,
    3-Way Match, Payment, Asset/Stock integration, and Audit events.
    """
    dossier = get_procurement_lifecycle_dossier(db=db, identifier=identifier)
    if not dossier:
        raise HTTPException(status_code=404, detail=f"Procurement file '{identifier}' not found")
    return ApiResponse(
        success=True,
        data=dossier,
        message=f"Procurement Lifecycle Dossier retrieved for {dossier.requisition_number}."
    )


@router.get("/reports/compliance-summary", response_model=ApiResponse[ComplianceSummaryResponse])
def get_p2p_compliance_summary(
    company: Optional[str] = None,
    db: Session = Depends(get_procurement_db)
):
    """
    Returns aggregate compliance metrics against ARG-SOP-PRC-001 controls
    including SoD violations blocked, strict bank title checks, 3-quote compliance,
    and 3-way match reconciliation success rate.
    """
    summary = get_compliance_summary(db=db, company=company)
    return ApiResponse(
        success=True,
        data=summary,
        message="P2P Compliance Summary computed successfully."
    )








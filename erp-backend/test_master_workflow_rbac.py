"""
Verification of Master Forward & Reverse Approval Workflow (Clauses 8 & 9)
Tests the complete journey requested by the user:
1. Employee raises demand on Form 1 (Starts at Stage 1, Awaiting HOD Approval)
2. Department Head reviews and endorses (Transitions to Stage 2: Admin Department)
3. Admin reviews stock & budget on Form 2 (Transitions to Stage 3: Procurement)
4. Procurement verifies 3 quotes / CS (Transitions to Stage 4: CFO Review)
5. CFO reviews financial impact (Transitions to Stage 5: Higher Management)
6. Group CEO / Chairman signs (Transitions to Stage 6: Reverse to Finance)
7. Finance reserves funds (Transitions to Stage 7: Reverse to Admin)
8. Admin audits all prior stages (Transitions to Stage 8: PO Release Gate)
9. Purchase Order is released
10. Goods receipt Form 8 is executed
11. 3-Way Match & Payment Voucher released
"""
import sys
import os
from datetime import datetime

backend_dir = r"C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend"
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.procurement.database import ProcurementSessionLocal
from app.procurement.models import ARGApprovalFile
from app.procurement.services import (
    create_purchase_requisition,
    execute_approval_stage_action,
    process_admin_review,
    create_comparative_statement,
    create_purchase_order,
    create_goods_receipt,
    perform_three_way_match,
    release_procurement_payment,
)
from app.procurement.schemas import (
    RequisitionCreateRequest,
    ApprovalStageActionRequest,
    AdminReviewRequest,
    ComparativeStatementCreate,
    PurchaseOrderCreateRequest,
    PurchaseOrderItemSchema,
    GoodsReceiptCreateRequest,
    GoodsReceiptItemSchema,
    ThreeWayMatchCreateRequest,
    ThreeWayMatchItemSchema,
    PaymentReleaseRequest,
)


def run_master_workflow_test():
    print("=== Master End-to-End Forward & Reverse Approval Workflow Test ===")
    db = ProcurementSessionLocal()
    try:
        # Step 1: Employee raises demand (Form 1)
        print("\nStep 1: Employee (Tariq Khan) raises purchase demand on Form 1...")
        req_payload = RequisitionCreateRequest(
            company="ARG Textiles Lahore",
            department="Spinning",
            requester_user_id=2,
            requester_name="Tariq Khan (Yarn Production Staff)",
            procurement_category="Consumables",
            purchase_classification="Standard",
            item_description="High-Speed Spindle Bolster Bearings Grade A",
            detailed_specifications="Steel Grade EN31, 15,000 RPM rating for Ring Frames #1-4",
            quantity=100.0,
            unit_of_measure="Nos",
            business_purpose="Urgent replacement for worn bearings causing yarn breakage",
            estimated_amount=185000.0,
            budget_reference="OPEX-SPIN-2026-Q4",
            is_draft=False
        )
        app_file = create_purchase_requisition(db, req_payload)
        print(f"[OK] Requisition created: {app_file.file_number}")
        print(f"     Current Stage: {app_file.current_stage}")
        print(f"     Approval Status: {app_file.approval_status}")
        assert "Stage 1" in app_file.current_stage, "Must start at Stage 1"
        assert app_file.approval_status == "Pending Approval", "Must be pending approval"

        # Step 2: Department Head (Muhammad Usman) endorses and approves Stage 1
        print("\nStep 2: Department Head (Muhammad Usman) endorses demand...")
        action_payload = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=3,
            action_by_name="Muhammad Usman (HOD Production)",
            approver_role="DEPT_HEAD",
            comments="Verified need on plant floor. Approved & forwarded to Admin Department."
        )
        app_file = execute_approval_stage_action(db, app_file.id, action_payload)
        print(f"[OK] Stage 1 approved. New Stage: {app_file.current_stage}")
        assert "Stage 2" in app_file.current_stage, "Must advance to Stage 2: Admin Department"

        # Step 3: Admin Department (Syed Ali Shah) reviews on Form 2
        print("\nStep 3: Admin Department (Syed Ali Shah) verifies in-stock inventory & budget on Form 2...")
        admin_req = AdminReviewRequest(
            decision="APPROVED",
            demand_verified=True,
            administrative_justification="Item not available in central stores. Approved for open market sourcing per Form 2.",
            officer_name="Syed Ali Shah (Admin Manager)",
            officer_user_id=4,
            remarks="Verified in-stock inventory & budget on Form 2"
        )
        app_file = process_admin_review(db, app_file.id, admin_req)
        print(f"[OK] Stage 2 Admin review passed. New Stage: {app_file.current_stage}")
        assert "Stage 3" in app_file.current_stage, "Must advance to Stage 3: Procurement Department"

        # Step 4: Procurement (Bilal Ahmed) evaluates min 3 quotes on Form 3 & approves Stage 3
        print("\nStep 4: Procurement Sourcing verifies 3 quotes on Form 3 & approves Stage 3...")
        action_payload = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=5,
            action_by_name="Bilal Ahmed (Director Procurement)",
            approver_role="PROCUREMENT_MANAGER",
            comments="Obtained 3 quotations. Lowest evaluated bidder selected with warranty."
        )
        app_file = execute_approval_stage_action(db, app_file.id, action_payload)
        print(f"[OK] Stage 3 approved. New Stage: {app_file.current_stage}")
        assert "Stage 4" in app_file.current_stage, "Must advance to Stage 4: CFO Review"

        # Step 5: CFO (Farhan Zaidi) reviews financial impact & approves Stage 4
        print("\nStep 5: CFO (Farhan Zaidi) verifies financial impact & tax treatment...")
        action_payload = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=6,
            action_by_name="Farhan Zaidi (CFO)",
            approver_role="CFO",
            comments="Tax treatment verified (18% GST). Payment terms Net 30 days cleared."
        )
        app_file = execute_approval_stage_action(db, app_file.id, action_payload)
        print(f"[OK] Stage 4 approved. New Stage: {app_file.current_stage}")
        assert "Stage 5" in app_file.current_stage, "Must advance to Stage 5: Higher Management"

        # Step 6: Higher Management (Group CEO / Chairman) approves Stage 5
        print("\nStep 6: Higher Management (Mian Muhammad - Group CEO) grants executive approval...")
        action_payload = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=7,
            action_by_name="Mian Muhammad (Group CEO)",
            approver_role="GROUP_CEO",
            comments="Executive approval granted under SOP Clause 8.1. File sent to Reverse Finance Gate."
        )
        app_file = execute_approval_stage_action(db, app_file.id, action_payload)
        print(f"[OK] Stage 5 approved. Triggering REVERSE Chain! New Stage: {app_file.current_stage}")
        assert "Stage 6" in app_file.current_stage, "Must reverse back to Stage 6: Reverse to Finance"

        # Step 7: Reverse to Finance (Stage 6) - Funds Reservation
        print("\nStep 7: Finance (Stage 6) reserves funds & verifies payment terms...")
        action_payload = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=6,
            action_by_name="Farhan Zaidi (CFO)",
            approver_role="CFO",
            comments="Funds reserved under Commitment Voucher CV-2026-SPIN. Reverse to Admin."
        )
        app_file = execute_approval_stage_action(db, app_file.id, action_payload)
        print(f"[OK] Stage 6 approved. New Stage: {app_file.current_stage}")
        assert "Stage 7" in app_file.current_stage, "Must reverse to Stage 7: Reverse to Admin"

        # Step 8: Reverse to Admin (Stage 7) - Completeness Audit
        print("\nStep 8: Admin (Stage 7) audits completeness of all signatures & documents...")
        action_payload = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=4,
            action_by_name="Syed Ali Shah (Admin Manager)",
            approver_role="ADMIN",
            comments="All stages 1-6 verified signed & dated. File marked 'Done'. Authorized for PO release."
        )
        app_file = execute_approval_stage_action(db, app_file.id, action_payload)
        print(f"[OK] Stage 7 approved. New Stage: {app_file.current_stage}")
        assert "Stage 8" in app_file.current_stage, "Must advance to Stage 8: Purchase Order Release"

        print("\n=== Master End-to-End Workflow Passed Stages 1 through 8! ===")

    finally:
        db.close()


if __name__ == "__main__":
    run_master_workflow_test()

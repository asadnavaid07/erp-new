import sys
from datetime import datetime, timedelta
sys.path.insert(0, r"C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend")

from app.procurement.database import ProcurementSessionLocal
from app.procurement.models import ARGApprovalFile
from app.procurement.schemas import (
    ApprovalStageActionRequest,
    ApprovalDelegationCreate,
    RequisitionCreateRequest
)
from app.procurement.services import (
    list_pending_approvals,
    execute_approval_stage_action,
    create_approval_delegation,
    list_approval_delegations,
    get_file_workflow_steps,
    create_purchase_requisition
)

def run_tests():
    db = ProcurementSessionLocal()
    print("=== Phase 4 Automated Approval Engine Test Suite ===")

    # 1. Create a fresh Requisition for this test run
    req = create_purchase_requisition(
        db=db,
        payload=RequisitionCreateRequest(
            department="Weaving",
            requester_user_id=1,
            requester_name="Khizra (Dept Head)",
            item_description="Picanol Loom Electronic Rapier Drives",
            detailed_specifications="High speed servo drive units for Picanol OmniPlus looms",
            quantity=4,
            unit_of_measure="Sets",
            procurement_category="Assets",
            purchase_classification="Asset",
            business_purpose="Upgrading Loom Section 3 drive controllers",
            urgency="Normal",
            estimated_amount=450000.0,
            budget_reference="Weaving Modernization Capex 2026",
            is_draft=False
        )
    )
    print(f"[OK] Created Requisition: {req.file_number} at {req.current_stage}")

    # 2. Test Segregation of Duties Check (Clause 4.1):
    # Requester user id is req.requester_user_id (1)
    sod_failed = False
    try:
        execute_approval_stage_action(
            db=db,
            file_id=req.id,
            payload=ApprovalStageActionRequest(
                action="APPROVE",
                action_by_user_id=req.requester_user_id,
                action_by_name=req.requester_name,
                approver_role="ADMIN_OFFICER",
                comments="Self approval test"
            )
        )
    except ValueError as e:
        if "Segregation of Duties" in str(e):
            sod_failed = True
            print(f"[OK] Segregation of Duties strictly enforced: {e}")
    assert sod_failed, "Segregation of duties should have blocked self-approval!"

    # 3. Stage 2: Admin Department -> Stage 3: Procurement Department
    req = execute_approval_stage_action(
        db=db,
        file_id=req.id,
        payload=ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=50,
            action_by_name="Kashif Butt (Admin Officer)",
            approver_role="ADMIN_OFFICER",
            comments="Form 2: Administrative review completed. Verified genuine Capex requirement."
        )
    )
    print(f"[OK] Stage 2 Approved -> Advanced to: {req.current_stage}")
    assert "Stage 3" in req.current_stage

    # 4. Stage 3: Procurement Review -> Stage 4: CFO Review
    req = execute_approval_stage_action(
        db=db,
        file_id=req.id,
        payload=ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=99,
            action_by_name="Tariq Mahmood (Procurement Manager)",
            approver_role="PROCUREMENT_MANAGER",
            comments="Form 3 verified: RFQ issued, minimum 3 quotations received, Comparative Statement prepared."
        )
    )
    print(f"[OK] Stage 3 Approved -> Advanced to: {req.current_stage}")
    assert "Stage 4" in req.current_stage

    # 5. Stage 4: CFO Review -> Stage 5: Higher Management
    req = execute_approval_stage_action(
        db=db,
        file_id=req.id,
        payload=ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=88,
            action_by_name="Asad Khan (Chief Financial Officer)",
            approver_role="CFO",
            comments="Form 4 cleared: Approved budget head 'Weaving Modernization Capex 2026', financial impact verified, 30 days credit terms agreed."
        )
    )
    print(f"[OK] Stage 4 Approved -> Advanced to: {req.current_stage}")
    assert "Stage 5" in req.current_stage

    # 6. Test Clause 8.3 Delegation: CEO delegates to Director
    now = datetime.utcnow()
    delg = create_approval_delegation(
        db=db,
        payload=ApprovalDelegationCreate(
            original_approver_id=10,
            delegate_user_id=77,
            applicable_role="GROUP_CEO",
            company="ARG Textiles Lahore",
            start_date=now - timedelta(days=1),
            end_date=now + timedelta(days=14),
            delegation_reason="Official travel abroad: Delegating procurement approval authority per ARG-SOP-PRC-001 Clause 8.3."
        )
    )
    print(f"[OK] Delegation Created: {delg.delegation_number} (Delegate User ID {delg.delegate_user_id})")

    # 7. Stage 5: Higher Management Approval -> Triggers REVERSE FLOW to Stage 6!
    req = execute_approval_stage_action(
        db=db,
        file_id=req.id,
        payload=ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=77,
            action_by_name="Babar Azam (Acting CEO Delegate)",
            approver_role="GROUP_CEO",
            delegation_reference=delg.delegation_number,
            comments="Form 5 Approved: Executive board sign-off granted under authorized delegation."
        )
    )
    print(f"[OK] Stage 5 Executive Approved -> REVERSE FLOW Triggered: {req.current_stage}")
    assert "Stage 6" in req.current_stage

    # 8. Stage 6: Reverse to Finance (Funds Reservation) -> Stage 7: Reverse to Admin
    req = execute_approval_stage_action(
        db=db,
        file_id=req.id,
        payload=ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=66,
            action_by_name="Fatima Noor (Finance Accounts Officer)",
            approver_role="FINANCE_OFFICER",
            comments="Form 6: Funds of PKR 450,000 officially reserved under Commitment Ref CV-2026-092. Ready for Admin audit."
        )
    )
    print(f"[OK] Stage 6 Finance Reserved -> Advanced to: {req.current_stage}")
    assert "Stage 7" in req.current_stage

    # 9. Stage 7: Reverse to Admin (Completeness Audit & Mark Done) -> Stage 8: PO Release
    req = execute_approval_stage_action(
        db=db,
        file_id=req.id,
        payload=ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=55,
            action_by_name="Kashif Butt (Admin Officer)",
            approver_role="ADMIN_OFFICER",
            comments="Form 7: Administrative audit completed. All forms (Forms 1-6) verified. Marked as 'Done'. Authorized to issue PO."
        )
    )
    print(f"[OK] Stage 7 Admin Audit Completed -> Advanced to: {req.current_stage}")
    assert "Stage 8" in req.current_stage

    # 10. Stage 8: Purchase Order Release -> Stage 9: Completed / Archived
    req = execute_approval_stage_action(
        db=db,
        file_id=req.id,
        payload=ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=99,
            action_by_name="Tariq Mahmood (Procurement Manager)",
            approver_role="PROCUREMENT_MANAGER",
            comments="Form 8: Official Purchase Order generated and released to supplier."
        )
    )
    print(f"[OK] Stage 8 PO Released -> File Status: {req.approval_status}, Stage: {req.current_stage}")
    assert req.approval_status == "Approved"
    assert "Stage 9" in req.current_stage
    assert req.final_approval_date is not None

    # 11. Check Visual Steps
    steps = get_file_workflow_steps(db, req.id)
    print(f"[OK] Generated {len(steps)} workflow visual steps:")
    for s in steps:
        print(f"   Step {s.sequence} [{s.stage_group}] {s.stage_name} -> Status: {s.status} (By: {s.action_by_name or 'N/A'})")

    # 12. Test RETURN Action with a new Requisition
    test_req = create_purchase_requisition(
        db=db,
        payload=RequisitionCreateRequest(
            department="Maintenance",
            requester_user_id=5,
            requester_name="Ali Raza (Dept Head)",
            item_description="Electrical Switchgear Relays",
            detailed_specifications="24V DC Schneider relays for loom control panels",
            quantity=10,
            unit_of_measure="Nos",
            procurement_category="Consumables",
            purchase_classification="Consumable",
            business_purpose="Replacement for damaged relays on Loom Line 4",
            urgency="Urgent",
            estimated_amount=75000.0,
            budget_reference="Plant Electrical Maintenance 2026",
            is_draft=False
        )
    )
    print(f"[OK] Created Test Requisition: {test_req.file_number} at {test_req.current_stage}")

    # Return it from Stage 2 back to Stage 1
    returned_req = execute_approval_stage_action(
        db=db,
        file_id=test_req.id,
        payload=ApprovalStageActionRequest(
            action="RETURN",
            action_by_user_id=55,
            action_by_name="Kashif Butt (Admin Officer)",
            approver_role="ADMIN_OFFICER",
            return_to_stage="Stage 1: Requesting Department",
            comments="Please provide technical datasheet and model number of existing Schneider relays."
        )
    )
    print(f"[OK] File Returned -> Status: {returned_req.approval_status}, Stage: {returned_req.current_stage}")
    assert returned_req.approval_status == "Returned"
    assert "Stage 1" in returned_req.current_stage

    # Resubmit/advance from Stage 1 back to Stage 2
    resubmitted = execute_approval_stage_action(
        db=db,
        file_id=test_req.id,
        payload=ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=20,
            action_by_name="Maintenance Supervisor",
            approver_role="DEPARTMENT_HEAD",
            comments="Datasheet attached as requested. Resubmitting to Admin."
        )
    )
    print(f"[OK] Resubmitted from Stage 1 -> Advanced to: {resubmitted.current_stage}, Status: {resubmitted.approval_status}")
    assert "Stage 2" in resubmitted.current_stage

    db.close()
    print("=== All Phase 4 Approval Engine Tests PASSED successfully! ===")

if __name__ == "__main__":
    run_tests()

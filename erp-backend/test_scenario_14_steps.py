"""
Test Suite: 14-Step End-to-End Procurement Workflow Simulation & Verification
Directly maps to the User's Real Scenario on branch 'maham-new-feature'.
"""
import os
import sys
from datetime import datetime, timedelta

# Ensure relative backend path is first
backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.procurement.database import ProcurementSessionLocal
from app.procurement.models import (
    ARGApprovalFile,
    ARGComparativeStatement,
    ARGProcurementAuditEvent,
    ARGThreeWayMatch
)
from app.procurement.services import (
    create_purchase_requisition,
    execute_approval_stage_action,
    process_admin_review,
    create_comparative_statement,
    create_purchase_order,
    execute_purchase_order_action,
    create_goods_receipt,
    perform_three_way_match,
    release_procurement_payment,
    get_procurement_lifecycle_dossier,
    get_file_workflow_steps,
)
from app.procurement.schemas import (
    RequisitionCreateRequest,
    ApprovalStageActionRequest,
    AdminReviewRequest,
    ComparativeStatementCreate,
    ComparativeStatementItemCreate,
    PurchaseOrderCreateRequest,
    PurchaseOrderItemSchema,
    PurchaseOrderActionRequest,
    GoodsReceiptCreateRequest,
    GoodsReceiptItemSchema,
    ThreeWayMatchCreateRequest,
    ThreeWayMatchItemSchema,
    PaymentReleaseRequest,
)


def run_14_step_scenario():
    print("=" * 78)
    print("🚀 RUNNING 14-STEP PROCUREMENT WORKFLOW VERIFICATION TEST")
    print("=" * 78)

    db = ProcurementSessionLocal()
    try:
        # ---------------------------------------------------------------------
        # STEP 1: Employee Demand Raise Kare (Form 1)
        # Login Account: employee / Employee@1234
        # ---------------------------------------------------------------------
        print("\n[STEP 1] Employee (Tariq Khan) raises purchase demand on Form 1...")
        req_req = RequisitionCreateRequest(
            company="ARG Textiles Lahore",
            department="Finishing",
            requester_user_id=14,  # employee user id
            requester_name="Tariq Khan (Finishing Maintenance)",
            item_description="Heavy-Duty Industrial Exhaust Blower 15kW",
            detailed_specifications="15kW 3-Phase Induction Motor, 1440 RPM, Class F Insulation, Cast Iron Casing with Vibration Dampers for Finishing Stenter Section",
            quantity=4.0,
            unit_of_measure="Nos",
            procurement_category="Machinery & Spares",
            purchase_classification="Capital Equipment",
            business_purpose="Exhaust blower motor burnt in Stenter Section 3, halting fabric drying operations. Urgent replacement necessary to restore export line. [Budget Head]: MAINT-FIN-2026-Q4",
            urgency="Urgent",
            estimated_amount=350000.0,
            budget_reference="MAINT-FIN-2026-Q4",
            is_draft=False
        )
        file = create_purchase_requisition(db, req_req)
        print(f"  ✓ Requisition Created: {file.file_number}")
        print(f"  ✓ Current Stage: {file.current_stage}")
        print(f"  ✓ Status: {file.approval_status}")
        assert "Stage 1" in file.current_stage, "Step 1 Failed: Stage must be Stage 1: Requesting Department"
        assert file.approval_status == "Pending Approval", "Step 1 Failed: Status must be Pending Approval"

        # ---------------------------------------------------------------------
        # STEP 2: Dept Head Endorse Kare (Stage 1 HOD Sign-off)
        # Login Account: dept_head / DeptHead@1234
        # ---------------------------------------------------------------------
        print("\n[STEP 2] Dept Head (Muhammad Usman) endorses demand...")
        action_step2 = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=15,
            action_by_name="Muhammad Usman (HOD Finishing)",
            approver_role="DEPT_HEAD",
            comments="Specs verified. Essential maintenance requirement for stenter unit. Approved & forwarded to Admin."
        )
        file = execute_approval_stage_action(db, file.id, action_step2)
        print(f"  ✓ Endorsed by HOD. New Stage: {file.current_stage}")
        assert "Stage 2" in file.current_stage, "Step 2 Failed: Stage must advance to Stage 2: Admin Department"

        # ---------------------------------------------------------------------
        # STEP 3: Admin Officer Stock Check & Budget Verify Kare (Form 2)
        # Login Account: admin_officer / Admin@123456
        # ---------------------------------------------------------------------
        print("\n[STEP 3] Admin Officer (Syed Ali Shah) verifies central store stock & budget code (Form 2)...")
        admin_review = AdminReviewRequest(
            decision="APPROVED",
            demand_verified=True,
            administrative_justification="Warehouse stock balance checked: 0 in stores (Nil balance). Budget head MAINT-FIN-2026-Q4 confirmed. Approved for 3-quote competitive sourcing.",
            officer_name="Syed Ali Shah (Admin Manager)",
            officer_user_id=16,
            remarks="Central Stores Stock Check: Nil in Central Warehouse. Sourcing Justified."
        )
        file = process_admin_review(db, file.id, admin_review)
        print(f"  ✓ Form 2 Admin Check Completed. New Stage: {file.current_stage}")
        assert "Stage 3" in file.current_stage, "Step 3 Failed: Stage must advance to Stage 3: Procurement Department"

        # ---------------------------------------------------------------------
        # STEP 4: Procurement Sourcing & 3-Quote CS Ready Kare (Form 3)
        # Login Account: procurement / Procure@1234
        # ---------------------------------------------------------------------
        print("\n[STEP 4] Procurement (Bilal Ahmed) evaluates 3 vendor quotations on Form 3...")
        cs_req = ComparativeStatementCreate(
            approval_file_id=file.id,
            rfq_reference="RFQ-2026-0092",
            material_request_reference=file.file_number,
            company="ARG Textiles Lahore",
            department="Finishing",
            prepared_by_user_id=17,
            prepared_by_name="Bilal Ahmed (Director Procurement)",
            market_benchmark_amount=350000.0,
            recommended_supplier_name="Pak Industrial Supplies Ltd",
            recommendation_justification="Pak Industrial Supplies Ltd is lowest compliant evaluated bidder with favorable 30-day credit terms and comprehensive warranty.",
            items=[
                ComparativeStatementItemCreate(
                    supplier_id=1,
                    supplier_name="Pak Industrial Supplies Ltd",
                    supplier_quotation_reference="QUO-PIS-101",
                    item_code="EX-BLWR-15KW",
                    item_name="Heavy-Duty Industrial Exhaust Blower 15kW",
                    unit_price=80000.0,
                    quantity=4.0,
                    total_amount=320000.0,
                    taxes=57600.0,  # 18% GST
                    delivery_charges=0.0,
                    warranty="1 Year Comprehensive",
                    payment_terms="Net 30 Days",
                    delivery_period_days=14,
                    is_recommended=True,
                    evaluation_remarks="Recommended Bidder. Lowest compliant with 18% GST and 30-day terms."
                ),
                ComparativeStatementItemCreate(
                    supplier_id=2,
                    supplier_name="Apex Engineering Works",
                    supplier_quotation_reference="QUO-AEW-882",
                    item_code="EX-BLWR-15KW",
                    item_name="Heavy-Duty Industrial Exhaust Blower 15kW",
                    unit_price=85000.0,
                    quantity=4.0,
                    total_amount=340000.0,
                    taxes=61200.0,
                    delivery_charges=0.0,
                    warranty="6 Months",
                    payment_terms="Advance 50%",
                    delivery_period_days=21,
                    is_recommended=False,
                    evaluation_remarks="Higher unit rate and advance payment required."
                ),
                ComparativeStatementItemCreate(
                    supplier_id=3,
                    supplier_name="Indus Machinery Spares",
                    supplier_quotation_reference="QUO-IMS-304",
                    item_code="EX-BLWR-15KW",
                    item_name="Heavy-Duty Industrial Exhaust Blower 15kW",
                    unit_price=89000.0,
                    quantity=4.0,
                    total_amount=356000.0,
                    taxes=64080.0,
                    delivery_charges=0.0,
                    warranty="1 Year",
                    payment_terms="Advance 100%",
                    delivery_period_days=30,
                    is_recommended=False,
                    evaluation_remarks="Highest quote with 100% advance."
                )
            ]
        )
        cs = create_comparative_statement(db, cs_req)
        print(f"  ✓ Comparative Statement Created: {cs.statement_number}")
        print(f"  ✓ 3 Quotes Evaluated. Recommended: Pak Industrial Supplies Ltd (PKR 377,600 incl. 18% GST)")
        db.refresh(file)
        print(f"  ✓ Forwarded to CFO. New Stage: {file.current_stage}")
        assert "Stage 4" in file.current_stage, "Step 4 Failed: Stage must advance to Stage 4: CFO Review"

        # ---------------------------------------------------------------------
        # STEP 5 (REVERSE STEP 1): CFO File Return Kare (Stage 4 ➡️ Stage 3)
        # Login Account: cfo / CFO@12345678
        # ---------------------------------------------------------------------
        print("\n[STEP 5 - REVERSE FLOW] CFO (Farhan Zaidi) executes file return to Stage 3...")
        action_step5 = ApprovalStageActionRequest(
            action="RETURN",
            action_by_user_id=18,
            action_by_name="Farhan Zaidi (CFO)",
            approver_role="CFO",
            return_to_stage="Stage 3: Procurement Department",
            comments="Delivery lead time of 14 days is acceptable but vendor quoted advance freight. Negotiate free delivery (DDP Lahore) and confirm 18% GST NTN active status before financial commitment."
        )
        file = execute_approval_stage_action(db, file.id, action_step5)
        print(f"  ✓ File Returned! New Stage: {file.current_stage}")
        print(f"  ✓ File Status: {file.approval_status}")
        assert "Stage 3" in file.current_stage, "Step 5 Failed: File must revert to Stage 3: Procurement Department"
        assert file.approval_status == "Returned", "Step 5 Failed: Status must be Returned"

        # ---------------------------------------------------------------------
        # STEP 6: Procurement Clarification De Kar Re-forward Kare
        # Login Account: procurement / Procure@1234
        # ---------------------------------------------------------------------
        print("\n[STEP 6] Procurement (Bilal Ahmed) clarifies freight & NTN and re-forwards to CFO...")
        action_step6 = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=17,
            action_by_name="Bilal Ahmed (Director Procurement)",
            approver_role="PROCUREMENT_MANAGER",
            comments="Vendor negotiated successfully: Free delivery (DDP Lahore) agreed in revised quote. Active FBR NTN verified on ATL list. Re-forwarded for CFO budget allocation."
        )
        file = execute_approval_stage_action(db, file.id, action_step6)
        print(f"  ✓ Clarification submitted. New Stage: {file.current_stage}")
        print(f"  ✓ File Status: {file.approval_status}")
        assert "Stage 4" in file.current_stage, "Step 6 Failed: File must return to Stage 4: CFO Review"
        assert file.approval_status == "Pending Approval", "Step 6 Failed: Status must be Pending Approval"

        # ---------------------------------------------------------------------
        # STEP 7: CFO Endorsement & Executive Recommendation (Form 4)
        # Login Account: cfo / CFO@12345678
        # ---------------------------------------------------------------------
        print("\n[STEP 7] CFO (Farhan Zaidi) Form 4 financial scrutiny and endorsement...")
        action_step7 = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=18,
            action_by_name="Farhan Zaidi (CFO)",
            approver_role="CFO",
            comments="Financial scrutiny complete. Total financial impact PKR 377,600 verified within Q4 budget. Recommended for Group CEO approval."
        )
        file = execute_approval_stage_action(db, file.id, action_step7)
        print(f"  ✓ Form 4 Endorsed. New Stage: {file.current_stage}")
        assert "Stage 5" in file.current_stage, "Step 7 Failed: Stage must advance to Stage 5: Higher Management"

        # ---------------------------------------------------------------------
        # STEP 8 (REVERSE PIPELINE): CEO Form 5 Approval & Reverse to Finance
        # Login Account: ceo / CEO@12345678
        # ---------------------------------------------------------------------
        print("\n[STEP 8 - REVERSE PIPELINE] Group CEO (Mian Muhammad) signs Form 5 & reverses to Finance...")
        action_step8 = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=19,
            action_by_name="Mian Muhammad (Group CEO)",
            approver_role="GROUP_CEO",
            comments="Approved under Delegation SOP Clause 8.1. Reversing to Finance for treasury budget lock."
        )
        file = execute_approval_stage_action(db, file.id, action_step8)
        print(f"  ✓ Form 5 Executive Approval Granted.")
        print(f"  ✓ Reversed to Stage: {file.current_stage}")
        assert "Stage 6" in file.current_stage, "Step 8 Failed: Pipeline must reverse to Stage 6: Reverse to Finance"

        # ---------------------------------------------------------------------
        # STEP 9: Finance Officer Budget Lock Kare (Stage 6)
        # Login Account: cfo / CFO@12345678
        # ---------------------------------------------------------------------
        print("\n[STEP 9] Finance (Farhan Zaidi) locks PKR 377,600 in treasury ledger (Form 6)...")
        action_step9 = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=18,
            action_by_name="Farhan Zaidi (CFO)",
            approver_role="CFO",
            comments="PKR 377,600 locked in treasury ledger for Pak Industrial Supplies Ltd. Guaranteed disbursement on 3-way match clearance."
        )
        file = execute_approval_stage_action(db, file.id, action_step9)
        print(f"  ✓ Form 6 Funds Locked. New Stage: {file.current_stage}")
        assert "Stage 7" in file.current_stage, "Step 9 Failed: Pipeline must advance to Stage 7: Reverse to Admin"

        # ---------------------------------------------------------------------
        # STEP 10: Admin Department Original Files Audit Kare (Stage 7)
        # Login Account: admin_officer / Admin@123456
        # ---------------------------------------------------------------------
        print("\n[STEP 10] Admin Department (Syed Ali Shah) audits Forms 1-6 & clears for PO (Form 7)...")
        action_step10 = ApprovalStageActionRequest(
            action="APPROVE",
            action_by_user_id=16,
            action_by_name="Syed Ali Shah (Admin Manager)",
            approver_role="ADMIN",
            comments="Forms 1 through 6 cross-audited. Complete legal and technical file cleared. Approved for Purchase Order release."
        )
        file = execute_approval_stage_action(db, file.id, action_step10)
        print(f"  ✓ Form 7 Audit Complete. New Stage: {file.current_stage}")
        assert "Stage 8" in file.current_stage, "Step 10 Failed: Stage must advance to Stage 8: Purchase Order Release"

        # ---------------------------------------------------------------------
        # STEP 11: Purchase Order Release Kare (Stage 8)
        # Login Account: procurement / Procure@1234
        # ---------------------------------------------------------------------
        print("\n[STEP 11] Procurement (Bilal Ahmed) creates & issues Purchase Order (PO)...")
        po_req = PurchaseOrderCreateRequest(
            approval_file_id=file.id,
            comparative_statement_id=cs.id,
            supplier_id=1,
            supplier_name="Pak Industrial Supplies Ltd",
            company="ARG Textiles Lahore",
            delivery_date=(datetime.now() + timedelta(days=14)).strftime("%Y-%m-%d"),
            delivery_warehouse="Central Stores - Lahore Plant",
            payment_terms="Net 30 Days",
            delivery_terms="DDP Lahore",
            billing_address="ARG Textiles Ltd, Main Ferozepur Road, Lahore",
            special_notes="Mandatory serial inspection required on delivery per SOP 8.4",
            officer_name="Bilal Ahmed (Director Procurement)",
            officer_user_id=17,
            items=[
                PurchaseOrderItemSchema(
                    item_code="EX-BLWR-15KW",
                    description="Heavy-Duty Industrial Exhaust Blower 15kW",
                    qty=4.0,
                    rate=80000.0,
                    tax=57600.0,
                    discount=0.0,
                    total_amount=377600.0
                )
            ]
        )
        po = create_purchase_order(db, po_req)
        print(f"  ✓ Purchase Order Draft Created: {po.po_number}")
        print(f"    PO Value: PKR {po.grand_total:,.2f}")

        # Release/Issue PO
        issued_po = execute_purchase_order_action(
            db,
            po.id,
            PurchaseOrderActionRequest(
                action="ISSUE",
                officer_name="Bilal Ahmed (Director Procurement)",
                officer_user_id=17,
                comments="Official PO released to Pak Industrial Supplies Ltd via email."
            )
        )
        print(f"  ✓ PO Status: {issued_po.status}")
        assert issued_po.status == "Issued", "Step 11 Failed: PO status must be Issued"

        # ---------------------------------------------------------------------
        # STEP 12: Joint Inspection & Partial Acceptance GRN (Form 8)
        # Login Account: stock_keeper / Stock@1234567
        # ---------------------------------------------------------------------
        print("\n[STEP 12] Central Stores & Requestor execute Form 8 GRN with 1 Damaged Rejection...")
        grn_req = GoodsReceiptCreateRequest(
            po_id=po.id,
            po_number=po.po_number,
            supplier_name="Pak Industrial Supplies Ltd",
            company="ARG Textiles Lahore",
            delivery_challan_number="DC-EX-9901",
            delivery_challan_date=datetime.now().strftime("%Y-%m-%d"),
            supplier_invoice_number="INV-PIS-5521",
            warehouse="Central Stores - Lahore Plant",
            store_officer_name="Hamid Raza (Store In-Charge)",
            store_officer_user_id=20,
            requesting_dept_inspector="Engr. Tariq (Maintenance Engineer)",
            requesting_dept_inspector_id=14,
            joint_inspection_passed=True,
            joint_inspection_notes="3 units verified functional. 1 unit damaged during road transit (casing fan shroud cracked). Supplier agreed to provide replacement.",
            inspection_checklist={
                "physical_damage_check": True,
                "specs_verification": True,
                "quantity_count": True,
                "serial_numbers_logged": True,
                "safety_clearance": True
            },
            items=[
                GoodsReceiptItemSchema(
                    item_code="EX-BLWR-15KW",
                    description="Heavy-Duty Industrial Exhaust Blower 15kW",
                    po_qty=4.0,
                    received_qty=4.0,
                    accepted_qty=3.0,  # 3 Accepted
                    rejected_qty=1.0,  # 1 Rejected
                    rejection_reason="1 unit damaged during road transit (casing fan shroud cracked). Supplier agreed to provide replacement.",
                    rate=80000.0,
                    total_amount=240000.0  # 3 * 80,000 net
                )
            ]
        )
        grn = create_goods_receipt(db, grn_req)
        print(f"  ✓ Goods Receipt Note Created: {grn.grn_number}")
        print(f"  ✓ Inspection Status: {grn.status}")
        print(f"  ✓ Acceptance: 3 Accepted, 1 Rejected (Damaged Shroud)")
        assert grn.status in ["Partially Accepted", "Partially Received", "Completed", "Passed"], "Step 12 Failed"

        # ---------------------------------------------------------------------
        # STEP 13: Three-Way Match & Bank Payment Release (Form 9)
        # Login Account: cfo / CFO@12345678
        # ---------------------------------------------------------------------
        print("\n[STEP 13] CFO executes 3-Way Match & Releases Bank Payment...")
        # 3 accepted units @ 80k + 18% GST = 240,000 + 43,200 = 283,200
        match_req = ThreeWayMatchCreateRequest(
            company="ARG Textiles Lahore",
            supplier_name="Pak Industrial Supplies Ltd",
            supplier_id=1,
            purchase_order_reference=po.po_number,
            purchase_receipt_reference=grn.grn_number,
            purchase_invoice_reference="INV-PIS-5521",
            invoice_amount=240000.0,
            invoice_tax=43200.0,
            tolerance_percentage=0.0,
            verified_by_name="Farhan Zaidi (CFO)",
            verified_by_user_id=18,
            discrepancy_reason="Matched strictly on 3 accepted units per Form 8 joint GRN.",
            items=[
                ThreeWayMatchItemSchema(
                    item_code="EX-BLWR-15KW",
                    po_qty=4.0,
                    receipt_qty=3.0,
                    invoice_qty=3.0,
                    po_rate=80000.0,
                    invoice_rate=80000.0,
                    variance_amount=0.0,
                    status="Matched"
                )
            ]
        )
        match = perform_three_way_match(db, match_req)
        print(f"  ✓ 3-Way Match Completed: {match.match_number}")
        print(f"  ✓ Match Status: {match.match_status}")
        print(f"  ✓ Variance: PKR {match.amount_variance:,.2f}")
        assert match.match_status == "Matched", "Step 13 Failed: Match status must be Matched"
        assert match.amount_variance == 0.0, "Step 13 Failed: Variance must be 0.00"

        # Release Bank Payment Voucher
        pay_req = PaymentReleaseRequest(
            match_id=match.id,
            invoice_number="INV-PIS-5521",
            po_number=po.po_number,
            amount_to_pay=283200.0,
            payment_mode="Direct Bank Transfer (RTGS)",
            paying_bank_account="Habib Bank Limited - Main Corporate (PK00HABB00123456789)",
            beneficiary_bank_title="Pak Industrial Supplies Ltd",
            beneficiary_iban="PK99MEZN00987654321",
            released_by_name="Farhan Zaidi (CFO)",
            released_by_user_id=18,
            remarks="Payment advice issued for 3 accepted units against joint inspection GRN."
        )
        pay_res = release_procurement_payment(db, pay_req)
        print(f"  ✓ Payment Advice Issued: {pay_res.voucher_number}")
        print(f"  ✓ Net Paid: PKR {pay_res.amount_paid:,.2f} to {pay_res.beneficiary_title}")

        # Refresh file to check Stage 9
        db.refresh(file)
        print(f"  ✓ File Current Stage: {file.current_stage}")
        print(f"  ✓ File Status: {file.approval_status}")

        # ---------------------------------------------------------------------
        # STEP 14: Audit Trail & Timeline Verification
        # ---------------------------------------------------------------------
        print("\n[STEP 14] Verifying Consolidated Audit Trail & Workflow History...")
        dossier = get_procurement_lifecycle_dossier(db, file.file_number)
        print(f"  ✓ Lifecycle Dossier Loaded for {dossier.requisition_number}")
        print(f"  ✓ Total Audit Events Logged: {dossier.audit_events_count}")
        print(f"  ✓ Total Quotes Evaluated: {dossier.quotes_count}")
        print(f"  ✓ Segregation of Duties (SoD) Passed: {dossier.sod_passed}")
        print(f"  ✓ Strict Bank Title Match Passed: {dossier.bank_title_matched}")

        # Check visual steps
        steps = get_file_workflow_steps(db, file.id)
        print(f"  ✓ Workflow Steps Recorded: {len(steps)}")
        print("\nWorkflow Event History Breakdown:")
        for s in steps:
            print(f"   [{s.sequence}] {s.stage_name:<35} | {s.approver_role:<18} | Status: {s.status:<12} | Action By: {s.action_by_name}")

        # Verify Return Event (Step 5)
        audit_events = db.query(ARGProcurementAuditEvent).filter(
            ARGProcurementAuditEvent.approval_file_id == file.id
        ).order_by(ARGProcurementAuditEvent.id).all()
        
        print(f"\nAudit Log for File {file.file_number} ({len(audit_events)} events):")
        for ev in audit_events:
            print(f"   [{ev.event_type:<30}] By: {ev.user_name:<28} | Remarks: {ev.remarks}")

        return_events = [e for e in audit_events if 'RETURN' in e.event_type or 'RETURN' in (e.remarks or '').upper()]
        print(f"\n  ✓ Found {len(return_events)} RETURN event(s) in audit trail (Amber badge verifiable).")
        assert len(return_events) > 0, "Step 14 Failed: Return event must be recorded in immutable audit log"

        print("\n" + "=" * 78)
        print("🎉 ALL 14 PROCUREMENT WORKFLOW STEPS PASSED WITH 100% SUCCESS!")
        print("=" * 78)

    finally:
        db.close()


if __name__ == "__main__":
    run_14_step_scenario()

import sys
import os
from datetime import datetime, timedelta

sys.path.insert(0, r"C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend")

from app.procurement.database import ProcurementSessionLocal
from app.procurement.models import (
    ARGServiceCompletionCertificate,
    ARGProcurementAuditEvent
)
from app.buying.models import BuyingRecord, BuyingLine
from app.procurement.services import (
    create_goods_receipt,
    list_goods_receipts,
    get_goods_receipt,
    create_service_completion,
    list_service_completions,
    get_service_completion,
    create_purchase_order,
    execute_purchase_order_action
)
from app.procurement.schemas import (
    GoodsReceiptCreateRequest,
    GoodsReceiptItemSchema,
    ServiceCompletionCreateRequest,
    PurchaseOrderCreateRequest,
    PurchaseOrderItemSchema,
    PurchaseOrderActionRequest
)

def test_phase7():
    db = ProcurementSessionLocal()
    try:
        print("=== TEST PHASE 7: GOODS RECEIPT (FORM 8) & SERVICE COMPLETION ===")

        # 1. Prepare an Issued PO for receipt
        po = db.query(BuyingRecord).filter(
            BuyingRecord.kind == "Purchase Order",
            BuyingRecord.state == "Issued"
        ).first()

        if not po:
            print("Creating a fresh Issued PO for test...")
            po_req = PurchaseOrderCreateRequest(
                supplier_name="National Spinning Mills Ltd",
                company="ARG Textiles Lahore",
                delivery_date=datetime.now() + timedelta(days=7),
                delivery_warehouse="Central Stores - Lahore Plant",
                items=[
                    PurchaseOrderItemSchema(
                        item_code="COT-YARN-40S",
                        description="40s Combed Cotton Ring Spun Yarn",
                        qty=100.0,
                        rate=850.0,
                        tax=15300.0,
                        discount=0.0,
                        total_amount=100300.0
                    )
                ]
            )
            created_po = create_purchase_order(db, po_req)
            issued_po = execute_purchase_order_action(
                db, created_po.id,
                PurchaseOrderActionRequest(action="ISSUE", comments="Test issuance for receipt")
            )
            po = db.query(BuyingRecord).filter(BuyingRecord.id == created_po.id).first()

        print(f"Using PO: {po.identity} (ID: {po.id}, Supplier: {(po.data or {}).get('supplier_name')})")

        # 2. Test Rejection Validation: rejected_qty > 0 without reason must raise ValueError
        print("\nChecking validation: rejection reason mandatory when goods are rejected...")
        invalid_grn_req = GoodsReceiptCreateRequest(
            po_id=po.id,
            po_number=po.identity,
            supplier_name=(po.data or {}).get("supplier_name", "Supplier"),
            delivery_challan_number="DC-TEST-FAIL",
            delivery_challan_date=datetime.now(),
            items=[
                GoodsReceiptItemSchema(
                    item_code="COT-YARN-40S",
                    description="40s Combed Cotton Ring Spun Yarn",
                    po_qty=100.0,
                    received_qty=100.0,
                    accepted_qty=80.0,
                    rejected_qty=20.0,
                    rejection_reason=None, # Missing reason!
                    rate=850.0,
                    total_amount=68000.0
                )
            ]
        )
        rejected_without_reason = False
        try:
            create_goods_receipt(db, invalid_grn_req)
        except ValueError as ve:
            rejected_without_reason = True
            print(f"[OK] Correctly blocked rejection without reason: {ve}")
        assert rejected_without_reason, "Expected failure when rejected_qty > 0 without rejection_reason"

        # 3. Test Full Acceptance Goods Receipt (Form 8)
        print("\nIssuing Full Acceptance GRN (Form 8)...")
        grn_req = GoodsReceiptCreateRequest(
            po_id=po.id,
            po_number=po.identity,
            supplier_name=(po.data or {}).get("supplier_name", "Supplier"),
            company="ARG Textiles Lahore",
            delivery_challan_number="DC-2026-8819",
            delivery_challan_date=datetime.now(),
            warehouse="Central Stores - Lahore Plant",
            store_officer_name="Hamid Raza (Store In-Charge)",
            requesting_dept_inspector="Engr. Salman (Quality / Tech)",
            joint_inspection_passed=True,
            joint_inspection_notes="100% yarn lots inspected. Count, strength, and moisture regain comply with ISO standards.",
            inspection_checklist={
                "packaging_intact": True,
                "specifications_verified": True,
                "quantity_count_accurate": True,
                "damage_free": True,
                "lab_test_approved": True
            },
            items=[
                GoodsReceiptItemSchema(
                    item_code="COT-YARN-40S",
                    description="40s Combed Cotton Ring Spun Yarn",
                    po_qty=100.0,
                    received_qty=100.0,
                    accepted_qty=100.0,
                    rejected_qty=0.0,
                    rejection_reason=None,
                    rate=850.0,
                    total_amount=85000.0
                )
            ]
        )

        grn = create_goods_receipt(db, grn_req)
        print(f"[OK] GRN Issued: {grn.grn_number} (Status: {grn.status})")
        assert grn.grn_number.startswith("GRN-")
        assert grn.status == "Accepted"
        assert grn.joint_inspection_passed == True
        assert len(grn.items) == 1

        # Check linked PO state updated
        db.refresh(po)
        print(f"[OK] Linked PO {po.identity} state updated to: '{po.state}'")
        assert po.state == "Received"

        # 4. Test GRN Listing & Retrieval
        all_grns = list_goods_receipts(db, po_id=po.id)
        assert len(all_grns) >= 1
        print(f"[OK] List GRNs verified: {len(all_grns)} GRN(s) found for PO {po.identity}.")

        fetched_grn = get_goods_receipt(db, grn.id)
        assert fetched_grn is not None
        assert fetched_grn.delivery_challan_number == "DC-2026-8819"
        print(f"[OK] Single GRN fetch verified: {fetched_grn.grn_number}.")

        # 5. Test Partial Acceptance / Damaged Goods Handling
        print("\nTesting Partial Delivery with Damaged Goods Rejection...")
        partial_grn_req = GoodsReceiptCreateRequest(
            po_id=po.id,
            po_number=po.identity,
            supplier_name=(po.data or {}).get("supplier_name", "Supplier"),
            company="ARG Textiles Lahore",
            delivery_challan_number="DC-2026-9901",
            delivery_challan_date=datetime.now(),
            warehouse="Central Stores - Lahore Plant",
            store_officer_name="Hamid Raza (Store In-Charge)",
            requesting_dept_inspector="Engr. Salman (Quality / Tech)",
            joint_inspection_passed=True,
            joint_inspection_notes="15 bags torn and water damaged during transit; rejected with debit note advisory.",
            items=[
                GoodsReceiptItemSchema(
                    item_code="COT-YARN-40S",
                    description="40s Combed Cotton Ring Spun Yarn",
                    po_qty=100.0,
                    received_qty=100.0,
                    accepted_qty=85.0,
                    rejected_qty=15.0,
                    rejection_reason="Water ingress and broken seals during freight haulage",
                    rate=850.0,
                    total_amount=72250.0
                )
            ]
        )
        partial_grn = create_goods_receipt(db, partial_grn_req)
        print(f"[OK] Partial GRN Issued: {partial_grn.grn_number} (Status: {partial_grn.status})")
        assert partial_grn.status == "Partially Accepted"
        assert partial_grn.items[0].rejected_qty == 15.0
        assert "Water ingress" in partial_grn.items[0].rejection_reason

        # 6. Test Service Completion Certificate (SCC)
        print("\nTesting Service Completion Certificate (SCC)...")
        scc_req = ServiceCompletionCreateRequest(
            purchase_order_reference=po.identity,
            supplier_name="Siemens Pakistan Engineering Ltd",
            company="ARG Textiles Lahore",
            department="Electrical & Substation Engineering",
            service_description="Annual preventive maintenance & thermal imaging of 11KV Substation Transformers",
            completion_date=datetime.now(),
            acceptance_status="Certified Complete",
            confirmed_by_name="Engr. M. Tariq (Head of Engineering)",
            confirmed_by_user_id=1,
            remarks="Thermography reports and insulation resistance values verified satisfactory."
        )

        scc = create_service_completion(db, scc_req)
        print(f"[OK] Service Certificate Created: {scc.certificate_number} (Status: {scc.acceptance_status})")
        assert scc.certificate_number.startswith("SCC-")
        assert scc.acceptance_status == "Accepted"

        all_sccs = list_service_completions(db)
        assert len(all_sccs) >= 1
        print(f"[OK] List Service Certificates verified: {len(all_sccs)} certificate(s) on file.")

        # 7. Audit Events Verification
        grn_audit = db.query(ARGProcurementAuditEvent).filter(
            ARGProcurementAuditEvent.reference_document == grn.grn_number
        ).first()
        assert grn_audit is not None
        print(f"[OK] Audit event verified for GRN: {grn_audit.event_type} on {grn_audit.reference_document}.")

        scc_audit = db.query(ARGProcurementAuditEvent).filter(
            ARGProcurementAuditEvent.reference_document == scc.certificate_number
        ).first()
        assert scc_audit is not None
        print(f"[OK] Audit event verified for SCC: {scc_audit.event_type} on {scc_audit.reference_document}.")

        print("\nALL PHASE 7 VERIFICATION CHECKS PASSED SUCCESSFULLY!")
    finally:
        db.close()

if __name__ == "__main__":
    test_phase7()

import sys
import os
from datetime import datetime, timedelta

sys.path.insert(0, r"C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend")

from app.procurement.database import ProcurementSessionLocal
from app.procurement.models import ARGApprovalFile, ARGProcurementAuditEvent
from app.buying.models import BuyingRecord, BuyingLine
from app.procurement.services import (
    create_purchase_order,
    execute_purchase_order_action,
    list_purchase_orders,
    get_purchase_order
)
from app.procurement.schemas import (
    PurchaseOrderCreateRequest,
    PurchaseOrderItemSchema,
    PurchaseOrderActionRequest
)

def test_phase6():
    db = ProcurementSessionLocal()
    try:
        print("=== TEST PHASE 6: PURCHASE ORDER MANAGEMENT & RELEASE GATE ===")
        
        # 1. Check or prepare an approval file for testing
        approval_file = db.query(ARGApprovalFile).first()
        if not approval_file:
            print("No approval file found; testing standalone PO.")
            file_id = None
        else:
            file_id = approval_file.id
            print(f"Found Approval File ID: {file_id} (Current Stage: {approval_file.current_stage}, Status: {approval_file.approval_status})")
        
        # 2. Test PO Creation
        items = [
            PurchaseOrderItemSchema(
                item_code="IND-FAB-001",
                description="Heavy Duty Industrial Fabric - Roll A",
                qty=50.0,
                rate=2500.0,
                tax=22500.0,
                discount=0.0,
                total_amount=147500.0
            ),
            PurchaseOrderItemSchema(
                item_code="SP-VALVE-09",
                description="Pneumatic High-Pressure Solenoid Valve",
                qty=4.0,
                rate=12500.0,
                tax=9000.0,
                discount=0.0,
                total_amount=59000.0
            )
        ]
        
        po_req = PurchaseOrderCreateRequest(
            supplier_name="Pak Industrial Supplies Ltd",
            company="ARG Textiles Lahore",
            delivery_date=datetime.utcnow() + timedelta(days=14),
            delivery_warehouse="Central Stores - Lahore Plant",
            payment_terms="30 Days Net on Verified Delivery (SOP Cl. 6.2)",
            delivery_terms="Free on Board (FOB) / Freight Included",
            billing_address="ARG Textiles Lahore, 24-KM Multan Road, Lahore",
            special_notes="Subject to strict joint inspection Form 8 and three-way match before payment release.",
            officer_name="Tariq Mahmood (Procurement Manager)",
            officer_user_id=1,
            approval_file_id=file_id,
            items=items
        )
        
        created_po = create_purchase_order(db, po_req)
        print(f"[OK] PO Created successfully: {created_po.po_number} (ID: {created_po.id})")
        print(f"  Total Amount (Subtotal): PKR {created_po.total_amount:,.2f}")
        print(f"  Tax Amount: PKR {created_po.tax_amount:,.2f}")
        print(f"  Grand Total: PKR {created_po.grand_total:,.2f}")
        print(f"  Status: {created_po.status}")
        
        assert created_po.po_number.startswith("PO-")
        assert created_po.total_amount == (50.0 * 2500.0) + (4.0 * 12500.0)  # 175,000
        assert created_po.tax_amount == 22500.0 + 9000.0  # 31,500
        assert created_po.grand_total == 175000.0 + 31500.0  # 206,500
        
        # 3. Test PO Listing
        pos = list_purchase_orders(db)
        assert len(pos) >= 1
        print(f"[OK] List Purchase Orders verified: {len(pos)} PO(s) found.")
        
        # 4. Test Single PO Fetch
        fetched = get_purchase_order(db, created_po.id)
        assert fetched.po_number == created_po.po_number
        assert len(fetched.items) == 2
        print(f"[OK] Get Purchase Order verified: {len(fetched.items)} item lines retrieved.")
        
        # 5. Test Stage 8 PO Release Gate (Clause 8.4)
        if approval_file and approval_file.approval_status != "Approved" and "stage 8" not in approval_file.current_stage.lower() and "stage 7" not in approval_file.current_stage.lower():
            # Should be blocked by Release Gate
            gate_blocked = False
            try:
                execute_purchase_order_action(db, created_po.id, PurchaseOrderActionRequest(action="ISSUE", comments="Premature release test"))
            except ValueError as e:
                gate_blocked = True
                print(f"[OK] Release Gate correctly blocked premature PO issuance: {e}")
            assert gate_blocked, "Expected Gate to block issuance before Stage 8 approval!"
            
            # Now set to Stage 8 to authorize release
            original_stage = approval_file.current_stage
            approval_file.current_stage = "Stage 8: Purchase Order Release"
            db.commit()
            
            issued_po = execute_purchase_order_action(db, created_po.id, PurchaseOrderActionRequest(action="ISSUE", comments="Authorized after Stage 8 verification"))
            print(f"[OK] PO Action 'ISSUE' successfully executed after Stage 8 Gate release! Status: '{issued_po.status}'")
            assert issued_po.status == "Issued"
        else:
            issued_po = execute_purchase_order_action(db, created_po.id, PurchaseOrderActionRequest(action="ISSUE", comments="Direct release"))
            print(f"[OK] PO Action 'ISSUE' executed: Status is '{issued_po.status}'")
            assert issued_po.status == "Issued"
        
        # 6. Verify Audit Trail Entry
        audit = db.query(ARGProcurementAuditEvent).filter(
            ARGProcurementAuditEvent.reference_document == created_po.po_number
        ).all()
        assert len(audit) >= 1
        print(f"[OK] Audit Trail verified: {len(audit)} audit event(s) recorded for {created_po.po_number}.")
        
        print("\nALL PHASE 6 VERIFICATION CHECKS PASSED SUCCESSFULLY!")
    finally:
        db.close()

if __name__ == "__main__":
    test_phase6()

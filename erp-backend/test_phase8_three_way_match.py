import sys
import os
from datetime import datetime, timedelta

sys.path.insert(0, r"C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend")

from app.procurement.database import ProcurementSessionLocal
from app.procurement.models import (
    ARGThreeWayMatch,
    ARGThreeWayMatchItem,
    ARGProcurementAuditEvent
)
from app.buying.models import BuyingRecord
from app.procurement.services import (
    perform_three_way_match,
    list_three_way_matches,
    get_three_way_match,
    release_procurement_payment
)
from app.procurement.schemas import (
    ThreeWayMatchCreateRequest,
    ThreeWayMatchItemSchema,
    PaymentReleaseRequest
)

def test_phase8():
    db = ProcurementSessionLocal()
    try:
        print("=== TEST PHASE 8: THREE-WAY MATCH & PAYMENT RELEASE ENGINE ===")

        # 1. Test Clean Three-Way Match (100% Compliant)
        print("\n1. Testing Clean Three-Way Match (Zero Variance)...")
        clean_req = ThreeWayMatchCreateRequest(
            company="ARG Textiles Lahore",
            supplier_name="Pak Industrial Supplies Ltd",
            purchase_order_reference="PO-2026-0003",
            purchase_receipt_reference="GRN-2026-0003",
            purchase_invoice_reference="INV-ARG-9901",
            invoice_amount=206500.0,
            invoice_tax=31500.0,
            verified_by_name="Tariq Mahmood (Finance Officer)",
            items=[
                ThreeWayMatchItemSchema(
                    item_code="IND-FAB-001",
                    po_qty=50.0,
                    receipt_qty=50.0,
                    invoice_qty=50.0,
                    po_rate=2500.0,
                    invoice_rate=2500.0,
                    variance_amount=0.0,
                    status="Matched"
                ),
                ThreeWayMatchItemSchema(
                    item_code="SP-VALVE-09",
                    po_qty=4.0,
                    receipt_qty=4.0,
                    invoice_qty=4.0,
                    po_rate=12500.0,
                    invoice_rate=12500.0,
                    variance_amount=0.0,
                    status="Matched"
                )
            ]
        )

        clean_match = perform_three_way_match(db, clean_req)
        print(f"[OK] Clean Three-Way Match created: {clean_match.match_number} (Status: {clean_match.match_status})")
        assert clean_match.match_number.startswith("3WM-")
        assert clean_match.match_status == "Matched"
        assert clean_match.amount_variance == 0.0
        assert len(clean_match.items) == 2

        # 2. Test Three-Way Match with Variance (Quantity & Price Discrepancies)
        print("\n2. Testing Discrepancy Flagging (Quantity & Rate Variance)...")
        variance_req = ThreeWayMatchCreateRequest(
            company="ARG Textiles Lahore",
            supplier_name="Pak Industrial Supplies Ltd",
            purchase_order_reference="PO-2026-0003",
            purchase_receipt_reference="GRN-2026-0003",
            purchase_invoice_reference="INV-ARG-9902-OVERBILL",
            invoice_amount=230000.0,
            invoice_tax=35000.0,
            verified_by_name="Tariq Mahmood (Finance Officer)",
            items=[
                ThreeWayMatchItemSchema(
                    item_code="IND-FAB-001",
                    po_qty=50.0,
                    receipt_qty=50.0,
                    invoice_qty=55.0, # Billed 55 vs received 50!
                    po_rate=2500.0,
                    invoice_rate=2700.0, # Billed 2700 vs PO rate 2500!
                    variance_amount=23500.0,
                    status="Rate Mismatch"
                )
            ]
        )

        var_match = perform_three_way_match(db, variance_req)
        print(f"[OK] Variance Three-Way Match created: {var_match.match_number} (Status: {var_match.match_status})")
        assert var_match.match_status == "Variance Detected"
        assert var_match.amount_variance > 0

        # 3. Test Payment Release Gate - Block payment on unapproved variance
        print("\n3. Testing Payment Gate: Attempting payment on match with Variance...")
        blocked_variance = False
        try:
            release_procurement_payment(db, PaymentReleaseRequest(
                match_id=var_match.id,
                invoice_number="INV-ARG-9902-OVERBILL",
                po_number="PO-2026-0003",
                amount_to_pay=230000.0,
                beneficiary_bank_title="Pak Industrial Supplies Ltd",
                beneficiary_iban="PK36HABB0000427901844201"
            ))
        except ValueError as ve:
            blocked_variance = True
            print(f"[OK] Correctly blocked payment for match with variance: {ve}")
        assert blocked_variance, "Expected payment release to be blocked on unapproved variance!"

        # 4. Test Payment Release Gate - Block third-party bank account (SOP Clause 6.2)
        print("\n4. Testing SOP Clause 6.2: Attempting payment to third-party bank title...")
        blocked_third_party = False
        try:
            release_procurement_payment(db, PaymentReleaseRequest(
                match_id=clean_match.id,
                invoice_number="INV-ARG-9901",
                po_number="PO-2026-0003",
                amount_to_pay=206500.0,
                beneficiary_bank_title="Farhan Personal Traders & Associates", # Third-party diverged title!
                beneficiary_iban="PK36MCB0000129481109401"
            ))
        except ValueError as ve:
            blocked_third_party = True
            print(f"[OK] Correctly blocked third-party bank title: {ve}")
        assert blocked_third_party, "Expected payment release to block third-party beneficiary!"

        # 5. Test Compliant Payment Disbursement
        print("\n5. Executing Compliant Payment Disbursement...")
        payment = release_procurement_payment(db, PaymentReleaseRequest(
            match_id=clean_match.id,
            invoice_number="INV-ARG-9901",
            po_number="PO-2026-0003",
            amount_to_pay=206500.0,
            payment_mode="Bank Wire / RTGS",
            paying_bank_account="HBL Corporate A/C - 00427901844201",
            beneficiary_bank_title="Pak Industrial Supplies Ltd",
            beneficiary_iban="PK36HABB0000427901844201",
            released_by_name="Rashid Khan (CFO)",
            remarks="Payment released following compliant three-way match and bank title validation."
        ))

        print(f"[OK] Payment Voucher Disbursed: {payment.voucher_number} (Amount: PKR {payment.amount_paid:,.2f})")
        assert payment.voucher_number.startswith("PV-")
        assert payment.status == "Released"
        assert payment.bank_title_matched == True

        # Check linked PO state
        po_rec = db.query(BuyingRecord).filter(BuyingRecord.identity == "PO-2026-0003").first()
        if po_rec:
            print(f"[OK] PO PO-2026-0003 status updated to: '{po_rec.state}'")
            assert po_rec.state == "Paid"

        # 6. Listing and Retrieval
        all_matches = list_three_way_matches(db)
        assert len(all_matches) >= 2
        print(f"[OK] List Three-Way Matches verified: {len(all_matches)} records on file.")

        single_fetch = get_three_way_match(db, clean_match.id)
        assert single_fetch is not None
        assert single_fetch.match_number == clean_match.match_number
        print(f"[OK] Single fetch verified: {single_fetch.match_number}.")

        # 7. Audit Events Verification
        match_audit = db.query(ARGProcurementAuditEvent).filter(
            ARGProcurementAuditEvent.reference_document == clean_match.match_number
        ).first()
        assert match_audit is not None
        print(f"[OK] Audit event verified for Match: {match_audit.event_type} on {match_audit.reference_document}.")

        payment_audit = db.query(ARGProcurementAuditEvent).filter(
            ARGProcurementAuditEvent.reference_document == payment.voucher_number
        ).first()
        assert payment_audit is not None
        print(f"[OK] Audit event verified for Payment: {payment_audit.event_type} on {payment_audit.reference_document}.")

        print("\nALL PHASE 8 VERIFICATION CHECKS PASSED SUCCESSFULLY!")
    finally:
        db.close()

if __name__ == "__main__":
    test_phase8()

import sys
from datetime import datetime
sys.path.insert(0, r"C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend")

from app.procurement.database import ProcurementSessionLocal
from app.procurement.schemas import (
    ComparativeStatementCreate,
    ComparativeStatementItemCreate,
    ProcurementExceptionCreate,
    ProcurementExceptionAction,
    RequisitionCreateRequest
)
from app.procurement.services import (
    create_comparative_statement,
    list_comparative_statements,
    create_procurement_exception,
    review_procurement_exception,
    create_purchase_requisition
)

def run_phase5_tests():
    db = ProcurementSessionLocal()
    print("=== Phase 5 Automated Comparative Statement Test Suite ===")

    # 1. Create a Requisition for testing Form 3 Sourcing
    req = create_purchase_requisition(
        db=db,
        payload=RequisitionCreateRequest(
            department="Finishing",
            requester_user_id=1,
            requester_name="Khizra (Dept Head)",
            item_description="Industrial Stenter Machine Lubrication Pumps",
            detailed_specifications="High pressure lubrication pumps for Monforts Stenter Line 2",
            quantity=2,
            unit_of_measure="Units",
            procurement_category="Consumables",
            purchase_classification="Consumable",
            business_purpose="Preventative maintenance for Stenter Line 2",
            urgency="Normal",
            estimated_amount=320000.0,
            budget_reference="Finishing Plant Spares 2026",
            is_draft=False
        )
    )
    print(f"[OK] Created Requisition: {req.file_number} (Budget: PKR {req.estimated_amount})")

    # 2. Test Rule: Minimum 3 Quotations (Clause 6.1)
    # Attempting with only 2 suppliers without justification -> MUST FAIL!
    rule1_failed = False
    try:
        create_comparative_statement(
            db=db,
            payload=ComparativeStatementCreate(
                approval_file_id=req.id,
                rfq_reference=f"RFQ-{req.file_number}",
                prepared_by_user_id=99,
                prepared_by_name="Tariq Mahmood",
                market_benchmark_amount=320000.0,
                items=[
                    ComparativeStatementItemCreate(
                        supplier_name="Supplier Alpha",
                        item_code="SP-01",
                        item_name="Lubrication Pump",
                        unit_price=160000.0,
                        quantity=2,
                        total_amount=320000.0,
                        is_recommended=True
                    ),
                    ComparativeStatementItemCreate(
                        supplier_name="Supplier Beta",
                        item_code="SP-01",
                        item_name="Lubrication Pump",
                        unit_price=170000.0,
                        quantity=2,
                        total_amount=340000.0,
                        is_recommended=False
                    )
                ]
            )
        )
    except ValueError as e:
        if "Clause 6.1 Violation" in str(e):
            rule1_failed = True
            print(f"[OK] Clause 6.1 strictly enforced: {e}")
    assert rule1_failed, "Should have failed due to fewer than 3 quotes without justification!"

    # 3. Test Rule: Lowest Evaluated Bidder Rule (Clause 6.1)
    # 3 quotes provided, but selecting higher priced supplier without justification -> MUST FAIL!
    rule2_failed = False
    try:
        create_comparative_statement(
            db=db,
            payload=ComparativeStatementCreate(
                approval_file_id=req.id,
                rfq_reference=f"RFQ-{req.file_number}",
                prepared_by_user_id=99,
                prepared_by_name="Tariq Mahmood",
                market_benchmark_amount=320000.0,
                recommended_supplier_name="Supplier Gamma", # 360k, whereas Alpha is 300k
                recommendation_justification="", # Missing justification!
                items=[
                    ComparativeStatementItemCreate(
                        supplier_name="Supplier Alpha",
                        item_code="SP-01",
                        item_name="Lubrication Pump",
                        unit_price=150000.0,
                        quantity=2,
                        total_amount=300000.0,
                        is_recommended=False
                    ),
                    ComparativeStatementItemCreate(
                        supplier_name="Supplier Beta",
                        item_code="SP-01",
                        item_name="Lubrication Pump",
                        unit_price=165000.0,
                        quantity=2,
                        total_amount=330000.0,
                        is_recommended=False
                    ),
                    ComparativeStatementItemCreate(
                        supplier_name="Supplier Gamma",
                        item_code="SP-01",
                        item_name="Lubrication Pump",
                        unit_price=180000.0,
                        quantity=2,
                        total_amount=360000.0,
                        is_recommended=True
                    )
                ]
            )
        )
    except ValueError as e:
        if "Lowest Evaluated Bidder Rule" in str(e):
            rule2_failed = True
            print(f"[OK] Lowest Evaluated Bidder Rule strictly enforced: {e}")
    assert rule2_failed, "Should have failed because higher bid recommended without justification!"

    # 4. Successful Form 3 Comparative Statement (3 quotes, Lowest Bidder recommended)
    cs = create_comparative_statement(
        db=db,
        payload=ComparativeStatementCreate(
            approval_file_id=req.id,
            rfq_reference=f"RFQ-{req.file_number}",
            prepared_by_user_id=99,
            prepared_by_name="Tariq Mahmood (Procurement Manager)",
            market_benchmark_amount=320000.0,
            recommended_supplier_name="Premier Industrial Solutions",
            recommendation_justification="Lowest compliant evaluated bidder meeting Monforts OEM specs and 7-day delivery.",
            items=[
                ComparativeStatementItemCreate(
                    supplier_name="Premier Industrial Solutions",
                    supplier_quotation_reference="PIS-QUO-88",
                    item_code="PUMP-01",
                    item_name="Monforts Lubrication Pump",
                    unit_price=145000.0,
                    quantity=2,
                    total_amount=290000.0,
                    delivery_period_days=7,
                    payment_terms="30 Days Credit",
                    warranty="1 Year Manufacturer",
                    is_recommended=True
                ),
                ComparativeStatementItemCreate(
                    supplier_name="Crescent Engineering Works",
                    supplier_quotation_reference="CEW-902",
                    item_code="PUMP-01",
                    item_name="Monforts Lubrication Pump",
                    unit_price=155000.0,
                    quantity=2,
                    total_amount=310000.0,
                    delivery_period_days=10,
                    payment_terms="15 Days Credit",
                    warranty="1 Year Standard",
                    is_recommended=False
                ),
                ComparativeStatementItemCreate(
                    supplier_name="Apex Techno Dynamics",
                    supplier_quotation_reference="ATD-441",
                    item_code="PUMP-01",
                    item_name="Monforts Lubrication Pump",
                    unit_price=160000.0,
                    quantity=2,
                    total_amount=320000.0,
                    delivery_period_days=14,
                    payment_terms="50% Advance",
                    warranty="6 Months Limited",
                    is_recommended=False
                )
            ]
        )
    )
    print(f"[OK] Comparative Statement Form 3 Created: {cs.statement_number}")
    print(f"     Recommended Supplier: {cs.recommended_supplier_name}")
    print(f"     Quotes Evaluated: {len(cs.items)}")
    assert cs.approval_status == "Submitted"
    assert len(cs.items) == 3

    # Check benchmark variance on recommended item (290,000 vs 320,000 benchmark = -30,000 savings!)
    rec_item = [it for it in cs.items if it.is_recommended][0]
    print(f"     Savings vs Benchmark: PKR {abs(float(rec_item.market_benchmark_diff)):,.2f} under budget!")
    assert float(rec_item.market_benchmark_diff) == -30000.0

    # 5. Test Single-Source Exception (Clause 7.2)
    exc = create_procurement_exception(
        db=db,
        payload=ProcurementExceptionCreate(
            exception_type="Single Source",
            approval_file_id=req.id,
            company="ARG Textiles Lahore",
            department="Spinning",
            requested_by_user_id=99,
            requested_by_name="Tariq Mahmood",
            justification="Sole authorized distributor of Rieter original turbine bearings in Pakistan.",
            approving_authority_role="GROUP_CEO",
            related_supplier_name="Rieter Pakistan Authorized Agency"
        )
    )
    print(f"[OK] Procurement Exception Created: {exc.exception_number} (Status: {exc.exception_status})")

    # Approve exception by Group CEO
    approved_exc = review_procurement_exception(
        db=db,
        exception_id=exc.id,
        payload=ProcurementExceptionAction(
            action="APPROVE",
            approving_user_id=10,
            approving_user_name="Mian Mansha (Group CEO)",
            approving_role="GROUP_CEO",
            remarks="Single-source authorized per OEM sole-agency certificate."
        )
    )
    print(f"[OK] Procurement Exception Reviewed: {approved_exc.exception_number} -> Status: {approved_exc.exception_status}")
    assert approved_exc.exception_status == "Approved"

    db.close()
    print("=== All Phase 5 Comparative Statement Tests PASSED successfully! ===")

if __name__ == "__main__":
    run_phase5_tests()

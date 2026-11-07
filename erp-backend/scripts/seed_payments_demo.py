"""Seed clearly labelled Payments demo records into the local SQLite database.

Run from erp-backend with:
    .venv/Scripts/python.exe scripts/seed_payments_demo.py

This is an explicit, additive command. It refuses non-local/non-project database
targets and never alters real company records. All seeded records use DEMO names.
"""
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import DATABASE_URL, SessionLocal, engine
from app.models.payments import (FinanceAccount, FinanceCompany, FinanceCompanyAccess,
    FinanceInvoice, FinanceParty, GeneralLedgerEntry, PaymentDocument)
from app.models.security import User
from app.schemas.payments import (AccountCreate, CompanyCreate, InvoiceCreate, PaymentEntryCreate,
    PaymentOrderCreate, PaymentRequestCreate, PartyCreate, PaymentAllocationInput)
from app.migrations import migrate_and_seed
from app.services import payments

COMPANY_NAME = "ARG Demo Sandbox (Sample Data)"


def main():
    db_path = Path(engine.url.database or "").resolve()
    expected_path = (Path(__file__).resolve().parents[1] / "arg_erp.db").resolve()
    if engine.url.get_backend_name() != "sqlite" or db_path != expected_path or Path(DATABASE_URL.replace("sqlite:///", "")).name != "arg_erp.db":
        raise SystemExit("Refusing to seed: this script only writes the project-local erp-backend/arg_erp.db SQLite database.")
    migrate_and_seed()
    with SessionLocal() as db:
        users = db.query(User).filter_by(is_active=True).order_by(User.id).all()
        if not users:
            raise SystemExit("Create an ARG user before seeding the Payments demo data.")
        actor = users[0]
        company = db.query(FinanceCompany).filter_by(name=COMPANY_NAME).one_or_none()
        if company is None:
            company_data = payments.create_company(db, actor.id, CompanyCreate(name=COMPANY_NAME, base_currency="PKR"))
            cid = company_data["id"]
        else:
            cid = company.id
        finance_roles = {"CFO", "FINANCE_HEAD", "FINANCE_EMPLOYEE"}
        for user in users:
            if finance_roles.intersection(role.name for role in user.roles) and not payments.has_company_access(db, user.id, cid):
                db.add(FinanceCompanyAccess(company_id=cid, user_id=user.id))
        db.commit()

        def account(code, name, typ, control=False):
            existing = db.query(FinanceAccount).filter_by(company_id=cid, code=code).one_or_none()
            if existing: return existing.id
            row = payments.create_account(db, actor.id, cid, AccountCreate(code=code, name=name,
                account_type=typ, currency="PKR", is_reconciliation_account=control))
            return row["id"]

        bank_id = account("DEMO-1000", "Demo Operating Bank", "ASSET")
        cash_id = account("DEMO-1010", "Demo Cash Account", "ASSET")
        ar_id = account("DEMO-1100", "Demo Accounts Receivable", "ASSET", True)
        ap_id = account("DEMO-2000", "Demo Accounts Payable", "LIABILITY", True)
        equity_id = account("DEMO-3000", "Demo Opening Equity", "EQUITY")
        revenue_id = account("DEMO-4000", "Demo Sales Revenue", "INCOME")
        expense_id = account("DEMO-5000", "Demo Operating Expense", "EXPENSE")
        company = db.get(FinanceCompany, cid)
        if company.receivable_account_id != ar_id or company.payable_account_id != ap_id:
            payments.configure_company(db, actor.id, cid, ar_id, ap_id)
        today = date.today()
        if not db.query(GeneralLedgerEntry).filter_by(company_id=cid, voucher_type="OPENING", voucher_id=bank_id).first():
            payments.create_opening_balance(db, actor.id, cid, bank_id, equity_id, Decimal("700000.00"), today,
                "DEMO ONLY — simulated opening balance; not company funds")

        customer_name = "Sample Customer — Crescent Retail (DEMO)"
        supplier_name = "Sample Supplier — Northstar Packaging (DEMO)"
        customer = db.query(FinanceParty).filter_by(company_id=cid, party_type="CUSTOMER", name=customer_name).one_or_none()
        supplier = db.query(FinanceParty).filter_by(company_id=cid, party_type="SUPPLIER", name=supplier_name).one_or_none()
        customer = customer or payments.create_party(db, actor.id, cid, PartyCreate(party_type="CUSTOMER", name=customer_name))
        supplier = supplier or payments.create_party(db, actor.id, cid, PartyCreate(party_type="SUPPLIER", name=supplier_name))
        sale = db.query(FinanceInvoice).filter_by(company_id=cid, number="DEMO-SINV-0001").one_or_none()
        purchase = db.query(FinanceInvoice).filter_by(company_id=cid, number="DEMO-PINV-0001").one_or_none()
        sale = sale or payments.create_invoice(db, actor.id, InvoiceCreate(company_id=cid, party_id=customer.id,
            number="DEMO-SINV-0001", invoice_type="SALES", posting_date=today-timedelta(days=18),
            due_date=today+timedelta(days=12), total_amount=Decimal("100000.00"), settlement_account_id=ar_id,
            offset_account_id=revenue_id, description="Sample receivable — demo data only"))
        purchase = purchase or payments.create_invoice(db, actor.id, InvoiceCreate(company_id=cid, party_id=supplier.id,
            number="DEMO-PINV-0001", invoice_type="PURCHASE", posting_date=today-timedelta(days=14),
            due_date=today+timedelta(days=16), total_amount=Decimal("85000.00"), settlement_account_id=ap_id,
            offset_account_id=expense_id, description="Sample payable — demo data only"))
        sale_id = sale.id if isinstance(sale, FinanceInvoice) else sale["id"]
        purchase_id = purchase.id if isinstance(purchase, FinanceInvoice) else purchase["id"]

        def entry(reference):
            return db.query(PaymentDocument).filter_by(company_id=cid, document_type="PAYMENT_ENTRY", reference_number=reference).one_or_none()

        def field(row, name):
            return getattr(row, name) if isinstance(row, PaymentDocument) else row[name]

        receipt = entry("DEMO-RCPT-0001")
        if receipt is None:
            receipt = payments.create_payment_entry(db, actor.id, PaymentEntryCreate(company_id=cid, payment_type="RECEIVE",
                posting_date=today-timedelta(days=3), amount=Decimal("25000.00"), party_id=customer.id, account_id=bank_id,
                allocations=[PaymentAllocationInput(invoice_id=sale_id, amount=Decimal("25000.00"))],
                mode_of_payment="Bank Transfer", reference_number="DEMO-RCPT-0001", remarks="Sample posted receipt"))
        if field(receipt, "status") == "DRAFT": payments.submit_payment_entry(db, actor.id, field(receipt, "id"))

        supplier_payment = entry("DEMO-PAY-0001")
        if supplier_payment is None:
            supplier_payment = payments.create_payment_entry(db, actor.id, PaymentEntryCreate(company_id=cid, payment_type="PAY",
                posting_date=today-timedelta(days=2), amount=Decimal("10000.00"), party_id=supplier.id, account_id=bank_id,
                allocations=[PaymentAllocationInput(invoice_id=purchase_id, amount=Decimal("10000.00"))],
                mode_of_payment="Bank Transfer", reference_number="DEMO-PAY-0001", remarks="Sample posted supplier payment"))
        if field(supplier_payment, "status") == "DRAFT": payments.submit_payment_entry(db, actor.id, field(supplier_payment, "id"))

        advance = entry("DEMO-ADV-0001")
        if advance is None:
            advance = payments.create_payment_entry(db, actor.id, PaymentEntryCreate(company_id=cid, payment_type="RECEIVE",
                posting_date=today-timedelta(days=1), amount=Decimal("5000.00"), party_id=customer.id, account_id=bank_id,
                mode_of_payment="Cash", reference_number="DEMO-ADV-0001", remarks="Sample unallocated advance"))
        if field(advance, "status") == "DRAFT": payments.submit_payment_entry(db, actor.id, field(advance, "id"))

        request = db.query(PaymentDocument).filter_by(company_id=cid, document_type="PAYMENT_REQUEST", invoice_id=sale_id).one_or_none()
        if request is None:
            request = payments.create_payment_request(db, actor.id, PaymentRequestCreate(company_id=cid,
                invoice_id=sale_id, amount=Decimal("20000.00"), posting_date=today,
                remarks="Sample customer collection request"))
        if field(request, "status") == "DRAFT": payments.submit_payment_request(db, actor.id, field(request, "id"))

        if entry("DEMO-RCPT-DRAFT-0001") is None:
            payments.create_payment_entry(db, actor.id, PaymentEntryCreate(company_id=cid, payment_type="RECEIVE",
                posting_date=today, amount=Decimal("10000.00"), party_id=customer.id, account_id=bank_id,
                allocations=[PaymentAllocationInput(invoice_id=sale_id, amount=Decimal("10000.00"))],
                payment_request_id=field(request, "id"),
                mode_of_payment="Bank Transfer", reference_number="DEMO-RCPT-DRAFT-0001", remarks="Sample draft linked to request"))

        order = db.query(PaymentDocument).filter_by(company_id=cid, document_type="PAYMENT_ORDER", remarks="Sample draft payment order").one_or_none()
        if order is None:
            payments.create_payment_order(db, actor.id, PaymentOrderCreate(company_id=cid, supplier_id=supplier.id,
                account_id=bank_id, posting_date=today+timedelta(days=1),
                invoices=[PaymentAllocationInput(invoice_id=purchase_id, amount=Decimal("40000.00"))],
                mode_of_payment="Bank Transfer", remarks="Sample draft payment order"))

        print(f"Created demo-only Payments data in {db_path} (company id={cid}).")
        print("The seeded PKR 700,000 opening balance is simulated and belongs only to this sandbox company.")
        print("Restart/refresh the app, then choose 'ARG Demo Sandbox (Sample Data)' in Payments.")


if __name__ == "__main__":
    main()

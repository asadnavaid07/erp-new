import unittest
from datetime import date
from decimal import Decimal
import secrets

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, func
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.models.payments import FinanceAccount, GeneralLedgerEntry, PaymentDocument
from app.models.security import Role, User
from app.security import hash_password
from app.schemas.payments import (AccountCreate, CompanyCreate, InvoiceCreate, PaymentEntryCreate,
    PaymentOrderCreate, PaymentRequestCreate, PartyCreate, PaymentAllocationInput, ReconciliationCreate)
from app.services import payments


class PaymentLedgerTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        @event.listens_for(self.engine, "connect")
        def foreign_keys(conn, _record): conn.execute("PRAGMA foreign_keys=ON")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, expire_on_commit=False)
        self.password = secrets.token_urlsafe(18)
        self.user = User(username="payments-test", email="payments@test.local", password_hash=hash_password(self.password),
            is_active=True, roles=[Role(name="CFO")])
        self.db.add(self.user); self.db.commit(); self.actor = self.user.id
        self.company = payments.create_company(self.db, self.actor, CompanyCreate(name="Test Co"))
        self.company_id = self.company["id"]
        self.bank = self.account("1000", "Operating Bank", "ASSET")
        self.bank_two = self.account("1010", "Petty Bank", "ASSET")
        self.receivable = self.account("1100", "Receivables", "ASSET", True)
        self.payable = self.account("2000", "Payables", "LIABILITY", True)
        self.equity = self.account("3000", "Opening Equity", "EQUITY")
        self.revenue = self.account("4000", "Sales Revenue", "INCOME")
        self.expense = self.account("5000", "Purchases", "EXPENSE")
        payments.configure_company(self.db, self.actor, self.company_id, self.receivable.id, self.payable.id)
        payments.create_opening_balance(self.db, self.actor, self.company_id, self.bank.id, self.equity.id, Decimal("1000"), date.today())
        self.customer = payments.create_party(self.db, self.actor, self.company_id, PartyCreate(party_type="CUSTOMER", name="Real Customer"))
        self.supplier = payments.create_party(self.db, self.actor, self.company_id, PartyCreate(party_type="SUPPLIER", name="Real Supplier"))

    def tearDown(self):
        self.db.close(); self.engine.dispose()

    def account(self, code, name, typ, control=False):
        row = payments.create_account(self.db, self.actor, self.company_id,
            AccountCreate(code=code, name=name, account_type=typ, is_reconciliation_account=control))
        return self.db.get(FinanceAccount, row["id"])

    def invoice(self, party_id, number, typ, amount):
        return payments.create_invoice(self.db, self.actor, InvoiceCreate(company_id=self.company_id, party_id=party_id,
            number=number, invoice_type=typ, posting_date=date.today(), due_date=date.today(), total_amount=Decimal(amount),
            settlement_account_id=self.receivable.id if typ == "SALES" else self.payable.id,
            offset_account_id=self.revenue.id if typ == "SALES" else self.expense.id))

    def test_receive_payment_updates_invoice_and_balances_ledger(self):
        invoice = self.invoice(self.customer["id"], "S-100", "SALES", "1000")
        request = payments.create_payment_request(self.db, self.actor, PaymentRequestCreate(company_id=self.company_id,
            invoice_id=invoice["id"], amount=Decimal("400"), posting_date=date.today()))
        request = payments.submit_payment_request(self.db, self.actor, request["id"])
        draft = payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
            payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("400"), party_id=self.customer["id"],
            account_id=self.bank.id, payment_request_id=request["id"], allocations=[PaymentAllocationInput(invoice_id=invoice["id"], amount=Decimal("400"))]))
        self.assertEqual(payments.invoices(self.db, self.company_id)[0]["outstanding_amount"], "1000.00")
        posted = payments.submit_payment_entry(self.db, self.actor, draft["id"])
        self.assertEqual(posted["status"], "SUBMITTED")
        self.assertEqual(payments.invoices(self.db, self.company_id)[0]["outstanding_amount"], "600.00")
        self.assertEqual(payments._account_balance(self.db, self.bank.id), Decimal("1400.00"))
        debit, credit = self.db.query(func.sum(GeneralLedgerEntry.debit), func.sum(GeneralLedgerEntry.credit)).filter_by(company_id=self.company_id).one()
        self.assertEqual(Decimal(str(debit)), Decimal(str(credit)))

    def test_payment_order_creates_draft_payment_without_moving_cash(self):
        invoice = self.invoice(self.supplier["id"], "P-100", "PURCHASE", "500")
        order = payments.create_payment_order(self.db, self.actor, PaymentOrderCreate(company_id=self.company_id,
            supplier_id=self.supplier["id"], account_id=self.bank.id, posting_date=date.today(),
            invoices=[PaymentAllocationInput(invoice_id=invoice["id"], amount=Decimal("300"))]))
        payments.submit_payment_order(self.db, self.actor, order["id"])
        draft = self.db.query(PaymentDocument).filter_by(document_type="PAYMENT_ENTRY", payment_order_id=order["id"]).one()
        self.assertEqual(draft.status, "DRAFT")
        self.assertEqual(payments._account_balance(self.db, self.bank.id), Decimal("1000.00"))
        payments.submit_payment_entry(self.db, self.actor, draft.id)
        self.assertEqual(payments.invoices(self.db, self.company_id, "PURCHASE")[0]["outstanding_amount"], "200.00")
        self.assertEqual(payments._account_balance(self.db, self.bank.id), Decimal("700.00"))

    def test_draft_entry_can_be_edited_and_resubmission_uses_updated_amount(self):
        invoice = self.invoice(self.customer["id"], "S-EDIT", "SALES", "800")
        draft = payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
            payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("100"), party_id=self.customer["id"],
            account_id=self.bank.id, allocations=[PaymentAllocationInput(invoice_id=invoice["id"], amount=Decimal("100"))]))
        updated = payments.update_payment_entry(self.db, self.actor, draft["id"], PaymentEntryCreate(company_id=self.company_id,
            payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("250"), party_id=self.customer["id"],
            account_id=self.bank.id, allocations=[PaymentAllocationInput(invoice_id=invoice["id"], amount=Decimal("250"))], reference_number="RCPT-EDITED"))
        self.assertEqual(updated["amount"], "250.00")
        self.assertEqual(updated["reference_number"], "RCPT-EDITED")
        self.assertEqual(self.db.query(GeneralLedgerEntry).filter_by(voucher_type="PAYMENT_ENTRY", voucher_id=draft["id"]).count(), 0)
        payments.submit_payment_entry(self.db, self.actor, draft["id"])
        self.assertEqual(payments.invoices(self.db, self.company_id)[0]["outstanding_amount"], "550.00")
        with self.assertRaises(payments.PaymentsError):
            payments.update_payment_entry(self.db, self.actor, draft["id"], PaymentEntryCreate(company_id=self.company_id,
                payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("1"), party_id=self.customer["id"], account_id=self.bank.id))

    def test_advance_reconciliation_allocates_without_second_bank_movement(self):
        invoice = self.invoice(self.customer["id"], "S-ADV", "SALES", "250")
        draft = payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
            payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("200"), party_id=self.customer["id"], account_id=self.bank.id))
        payment = payments.submit_payment_entry(self.db, self.actor, draft["id"])
        before = self.db.query(GeneralLedgerEntry).filter_by(voucher_type="PAYMENT_ENTRY", voucher_id=draft["id"]).count()
        result = payments.reconcile(self.db, self.actor, ReconciliationCreate(company_id=self.company_id, payment_id=draft["id"],
            allocations=[PaymentAllocationInput(invoice_id=invoice["id"], amount=Decimal("150"))]))
        self.assertEqual(result["document_type"], "RECONCILIATION")
        self.assertEqual(payments.invoices(self.db, self.company_id)[0]["outstanding_amount"], "100.00")
        self.assertEqual(payments.get_document(self.db, draft["id"])["unallocated_amount"], "50.00")
        self.assertEqual(self.db.query(GeneralLedgerEntry).filter_by(voucher_type="PAYMENT_ENTRY", voucher_id=draft["id"]).count(), before)
        self.assertEqual(payments._account_balance(self.db, self.bank.id), Decimal("1200.00"))

    def test_internal_transfer_posts_balanced_lines_and_cancel_reverses_entry(self):
        draft = payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
            payment_type="INTERNAL_TRANSFER", posting_date=date.today(), amount=Decimal("100"), account_id=self.bank.id,
            transfer_target_account_id=self.bank_two.id))
        posted = payments.submit_payment_entry(self.db, self.actor, draft["id"])
        self.assertEqual(posted["status"], "SUBMITTED")
        self.assertEqual(payments._account_balance(self.db, self.bank.id), Decimal("900.00"))
        self.assertEqual(payments._account_balance(self.db, self.bank_two.id), Decimal("100.00"))
        payments.cancel_document(self.db, self.actor, draft["id"])
        self.assertEqual(payments._account_balance(self.db, self.bank.id), Decimal("1000.00"))
        self.assertEqual(payments._account_balance(self.db, self.bank_two.id), Decimal("0.00"))
        original = self.db.query(GeneralLedgerEntry).filter_by(voucher_type="PAYMENT_ENTRY", voucher_id=draft["id"]).all()
        reversals = self.db.query(GeneralLedgerEntry).filter_by(voucher_type="PAYMENT_REVERSAL", voucher_id=draft["id"]).all()
        self.assertEqual(len(original), 2); self.assertEqual(len(reversals), 2)
        self.assertTrue(all(entry.reversal_of_id for entry in reversals))

    def test_rejects_wrong_party_overallocation_and_overdraw(self):
        inv = self.invoice(self.customer["id"], "S-ERR", "SALES", "50")
        with self.assertRaises(payments.PaymentsError):
            payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
                payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("51"), party_id=self.customer["id"],
                account_id=self.bank.id, allocations=[PaymentAllocationInput(invoice_id=inv["id"], amount=Decimal("51"))]))
        overdraft = payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
            payment_type="PAY", posting_date=date.today(), amount=Decimal("1001"), party_id=self.supplier["id"], account_id=self.bank.id))
        with self.assertRaises(payments.PaymentsError): payments.submit_payment_entry(self.db, self.actor, overdraft["id"])
        draft = payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
            payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("10"), party_id=self.customer["id"], account_id=self.bank.id,
            allocations=[PaymentAllocationInput(invoice_id=inv["id"], amount=Decimal("10"))]))
        with self.assertRaises(payments.PaymentsError):
            payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
                payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("10"), party_id=999, account_id=self.bank.id,
                allocations=[PaymentAllocationInput(invoice_id=inv["id"], amount=Decimal("10"))]))
        other = payments.create_payment_entry(self.db, self.actor, PaymentEntryCreate(company_id=self.company_id,
            payment_type="RECEIVE", posting_date=date.today(), amount=Decimal("45"), party_id=self.customer["id"], account_id=self.bank.id,
            allocations=[PaymentAllocationInput(invoice_id=inv["id"], amount=Decimal("45"))]))
        payments.submit_payment_entry(self.db, self.actor, other["id"])
        with self.assertRaises(payments.PaymentsError):
            payments.submit_payment_entry(self.db, self.actor, draft["id"])
        self.assertEqual(self.db.query(GeneralLedgerEntry).filter_by(voucher_type="PAYMENT_ENTRY", voucher_id=draft["id"]).count(), 0)

    def test_authenticated_api_enforces_company_access(self):
        from app.main import app
        self.db.add(User(username="unassigned-finance", email="unassigned@test.local", password_hash=hash_password(self.password),
            is_active=True, roles=[self.db.query(Role).filter_by(name="CFO").one()]))
        self.db.commit()
        def override_db():
            session = Session(self.engine, expire_on_commit=False)
            try: yield session
            finally: session.close()
        app.dependency_overrides[get_db] = override_db
        try:
            client = TestClient(app)
            self.assertEqual(client.get("/api/payments/companies").status_code, 401)
            token = client.post("/api/auth/login", json={"username_or_email": self.user.email, "password": self.password}).json()["access_token"]
            allowed = client.get(f"/api/payments/dashboard?company_id={self.company_id}", headers={"Authorization": f"Bearer {token}"})
            self.assertEqual(allowed.status_code, 200, allowed.text)
            self.assertEqual(allowed.json()["totals"]["received_amount"], "0.00")
            other = client.post("/api/auth/login", json={"username_or_email": "unassigned-finance", "password": self.password}).json()["access_token"]
            denied = client.get(f"/api/payments/accounts?company_id={self.company_id}", headers={"Authorization": f"Bearer {other}"})
            self.assertEqual(denied.status_code, 403)
            client.close()
        finally:
            app.dependency_overrides.pop(get_db, None)


if __name__ == "__main__": unittest.main()

import secrets
import tempfile
import unittest
from datetime import date
from decimal import Decimal
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models.cash_management import CashAccount, CashLedgerAccount, ExpenseCategory
from app.models.security import Role, User
from app.security import hash_password
from app.services.cash_management import initialize_company_cash
from app.services.identity import provision_first_cfo


class CashManagementApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        @event.listens_for(self.engine, "connect")
        def enable_fk(connection, _record):
            connection.execute("PRAGMA foreign_keys=ON")

        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, expire_on_commit=False)
        cfo_role = Role(name="CFO", description="Test CFO")
        employee_role = Role(name="EMPLOYEE", description="Test employee")
        self.cfo_password = secrets.token_urlsafe(18)
        self.employee_password = secrets.token_urlsafe(18)
        self.other_password = secrets.token_urlsafe(18)
        self.cfo = User(username="test-cfo", email="cfo@example.test", password_hash=hash_password(self.cfo_password),
                        roles=[cfo_role], is_active=True)
        self.employee = User(username="test-employee", email="employee@example.test", password_hash=hash_password(self.employee_password),
                             roles=[employee_role], is_active=True)
        self.other_employee = User(username="other-employee", email="other@example.test", password_hash=hash_password(self.other_password),
                                   roles=[employee_role], is_active=True)
        self.inactive_password = secrets.token_urlsafe(18)
        self.inactive = User(username="inactive-user", email="inactive@example.test", password_hash=hash_password(self.inactive_password),
                             roles=[employee_role], is_active=False)
        company = CashAccount(account_name="Company Cash", account_type="COMPANY")
        employee_account = CashAccount(account_name="Employee Cash", account_type="EMPLOYEE", owner=self.employee)
        category = ExpenseCategory(category_name="Office Supplies", is_active=True)
        self.db.add_all([self.cfo, self.employee, self.other_employee, self.inactive, company, employee_account, category])
        self.db.flush()
        self.db.add_all([
            CashLedgerAccount(account_name=company.account_name, account_kind="CASH", cash_account=company),
            CashLedgerAccount(account_name=employee_account.account_name, account_kind="CASH", cash_account=employee_account),
            CashLedgerAccount(account_name=category.category_name, account_kind="EXPENSE", expense_category=category),
        ])
        self.db.commit()
        self.cfo_id = self.cfo.id
        self.employee_id = self.employee.id
        self.employee_account_id = employee_account.id
        self.category_id = category.id
        self.company_id = company.id
        initialize_company_cash(self.db, amount="1000.00", actor_id=self.cfo_id, idempotency_key="api-test-opening")
        self.db.rollback()

        def override_get_db():
            session = Session(self.engine, expire_on_commit=False)
            try:
                yield session
            finally:
                session.close()

        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)
        self.storage_dir = tempfile.TemporaryDirectory()
        from app.services import file_storage
        self.previous_storage_root = file_storage.STORAGE_ROOT
        file_storage.STORAGE_ROOT = Path(self.storage_dir.name)
        self.cfo_token = self._login("test-cfo", self.cfo_password)
        self.employee_token = self._login("employee@example.test", self.employee_password)
        self.other_token = self._login("other-employee", self.other_password)

    def tearDown(self):
        from app.services import file_storage
        file_storage.STORAGE_ROOT = self.previous_storage_root
        self.storage_dir.cleanup()
        app.dependency_overrides.pop(get_db, None)
        self.client.close()
        self.db.close()
        self.engine.dispose()

    def _login(self, login, password):
        response = self.client.post("/api/auth/login", json={"username_or_email": login, "password": password})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["access_token"]

    def _auth(self, token):
        return {"Authorization": f"Bearer {token}"}

    def test_login_inactive_logout_and_cfo_authorization(self):
        self.assertEqual(self.client.get("/api/health").json(), {
            "status": "healthy", "backend": "Python FastAPI",
            "module": "Assets, CRM, Cash Management and Manufacturing",
        })
        self.assertEqual(self.client.post("/api/auth/login", json={
            "username_or_email": "test-cfo", "password": "not-the-password",
        }).status_code, 401)
        self.assertEqual(self.client.post("/api/auth/login", json={
            "username_or_email": "inactive-user", "password": self.inactive_password,
        }).status_code, 401)
        self.assertEqual(self.client.get("/api/cash/dashboard").status_code, 401)
        self.assertEqual(self.client.get("/api/cash/dashboard", headers=self._auth(self.employee_token)).status_code, 403)
        dashboard = self.client.get("/api/cash/dashboard", headers=self._auth(self.cfo_token))
        self.assertEqual(dashboard.status_code, 200, dashboard.text)
        self.assertEqual(dashboard.json()["company_cash_balance"], "1000.00")
        me = self.client.get("/api/auth/me", headers=self._auth(self.employee_token))
        self.assertEqual(me.status_code, 200)
        self.assertIn("EMPLOYEE", me.json()["roles"])
        self.assertEqual(self.client.post("/api/auth/logout", headers=self._auth(self.employee_token)).status_code, 204)
        self.assertEqual(self.client.get("/api/auth/me", headers=self._auth(self.employee_token)).status_code, 401)

    def test_allocation_and_expense_apis_are_idempotent_and_balanced(self):
        headers = {**self._auth(self.cfo_token), "Idempotency-Key": "allocation-api-key-1"}
        allocation_payload = {
            "employee_id": self.employee_id, "amount": "250.00", "allocation_type": "MONTHLY",
            "allocation_date": date.today().isoformat(), "description": "Monthly cash",
        }
        created = self.client.post("/api/cash/allocations", headers=headers, json=allocation_payload)
        self.assertEqual(created.status_code, 201, created.text)
        repeated = self.client.post("/api/cash/allocations", headers=headers, json=allocation_payload)
        self.assertEqual(repeated.status_code, 201, repeated.text)
        self.assertEqual(created.json()["id"], repeated.json()["id"])
        allocation_id = created.json()["id"]
        self.assertEqual(self.client.post(f"/api/cash/allocations/{allocation_id}/post", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "pre-handover-post-test",
        }).status_code, 409)
        confirmed = self.client.post(f"/api/cash/allocations/{allocation_id}/confirm-handover",
                                     headers=self._auth(self.cfo_token))
        self.assertEqual(confirmed.status_code, 200, confirmed.text)
        posted = self.client.post(f"/api/cash/allocations/{allocation_id}/post",
                                  headers={**self._auth(self.cfo_token), "Idempotency-Key": "allocation-post-1"})
        self.assertEqual(posted.status_code, 200, posted.text)
        expense_headers = {**self._auth(self.employee_token), "Idempotency-Key": "expense-api-key-1"}
        expense_payload = {
            "cash_account_id": self.employee_account_id, "category_id": self.category_id,
            "title": "Printer paper", "amount": "32.50", "purchase_date": date.today().isoformat(),
        }
        expense = self.client.post("/api/cash/expenses", headers=expense_headers, json=expense_payload)
        self.assertEqual(expense.status_code, 201, expense.text)
        repeat_expense = self.client.post("/api/cash/expenses", headers=expense_headers, json=expense_payload)
        self.assertEqual(repeat_expense.status_code, 201, repeat_expense.text)
        self.assertEqual(expense.json()["id"], repeat_expense.json()["id"])
        account = self.client.get("/api/cash/accounts/me", headers=self._auth(self.employee_token))
        self.assertEqual(account.status_code, 200, account.text)
        self.assertEqual(account.json()["balance"], "217.50")
        expense_id = expense.json()["id"]
        review = self.client.post(f"/api/cash/expenses/{expense_id}/reviews", headers=self._auth(self.cfo_token),
                                  json={"review_status": "REVIEWED", "comments": "Receipt checked"})
        self.assertEqual(review.status_code, 201, review.text)
        self.assertEqual(review.json()["review_status"], "REVIEWED")
        returned = self.client.post("/api/cash/returns", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "return-api-key-1",
        }, json={"employee_account_id": self.employee_account_id, "amount": "10.00"})
        self.assertEqual(returned.status_code, 201, returned.text)
        refund = self.client.post(f"/api/cash/expenses/{expense_id}/refunds", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "refund-api-key-1",
        }, json={"amount": "5.00"})
        self.assertEqual(refund.status_code, 201, refund.text)
        adjustment = self.client.post("/api/cash/adjustments", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "adjust-api-key-1",
        }, json={"cash_account_id": self.employee_account_id, "amount": "2.00",
                 "adjustment_type": "INCREASE", "reason": "Approved correction"})
        self.assertEqual(adjustment.status_code, 201, adjustment.text)
        self.assertEqual(adjustment.json()["adjustment_type"], "INCREASE")
        ledger = self.client.get("/api/cash/transactions", headers=self._auth(self.cfo_token))
        self.assertEqual(ledger.status_code, 200, ledger.text)
        for transaction in ledger.json()["items"]:
            debits = sum(float(entry["amount"]) for entry in transaction["entries"] if entry["entry_type"] == "DEBIT")
            credits = sum(float(entry["amount"]) for entry in transaction["entries"] if entry["entry_type"] == "CREDIT")
            self.assertAlmostEqual(debits, credits)
        self.assertEqual(self.client.get("/api/cash/accounts/employees", headers=self._auth(self.employee_token)).status_code, 403)

    def test_cfo_employee_list_handover_and_reconciliation_request(self):
        employees = self.client.get("/api/cash/employees", headers=self._auth(self.cfo_token))
        self.assertEqual(employees.status_code, 200, employees.text)
        self.assertIn(self.employee_id, [row["id"] for row in employees.json()])
        self.assertIsNone(next(row for row in employees.json() if row["id"] == self.employee_id)["department"])
        self.assertEqual(self.client.get("/api/cash/employees", headers=self._auth(self.employee_token)).status_code, 403)

        allocation = self.client.post("/api/cash/allocations", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "handover-test-key",
        }, json={"employee_id": self.employee_id, "amount": "50.00", "allocation_type": "ADDITIONAL",
                 "allocation_date": date.today().isoformat()})
        self.assertEqual(allocation.status_code, 201, allocation.text)
        allocation_id = allocation.json()["id"]
        self.assertEqual(allocation.json()["status"], "INITIATED")
        self.assertEqual(self.client.post(f"/api/cash/allocations/{allocation_id}/confirm-handover",
                                          headers=self._auth(self.employee_token)).status_code, 403)
        confirmed = self.client.post(f"/api/cash/allocations/{allocation_id}/confirm-handover",
                                     headers=self._auth(self.cfo_token))
        self.assertEqual(confirmed.status_code, 200, confirmed.text)
        self.assertEqual(confirmed.json()["status"], "ACKNOWLEDGED")
        posted = self.client.post(f"/api/cash/allocations/{allocation_id}/post", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "handover-post-test-key",
        })
        self.assertEqual(posted.status_code, 200, posted.text)
        self.assertEqual(posted.json()["status"], "POSTED")

        request = self.client.post("/api/cash/reconciliation-requests", headers=self._auth(self.cfo_token),
                                   json={"employee_id": self.employee_id, "request_note": "Count physical cash"})
        self.assertEqual(request.status_code, 201, request.text)
        duplicate = self.client.post("/api/cash/reconciliation-requests", headers=self._auth(self.cfo_token),
                                     json={"employee_id": self.employee_id})
        self.assertEqual(duplicate.status_code, 409)
        submission = self.client.post("/api/cash/reconciliations", headers=self._auth(self.employee_token),
                                      json={"cash_account_id": self.employee_account_id,
                                            "actual_balance": "50.00", "explanation": "Cash counted"})
        self.assertEqual(submission.status_code, 201, submission.text)
        requests = self.client.get("/api/cash/reconciliation-requests", headers=self._auth(self.cfo_token))
        self.assertEqual(requests.status_code, 200, requests.text)
        self.assertEqual(requests.json()["items"][0]["status"], "RESPONDED")
        self.assertEqual(requests.json()["items"][0]["reconciliation_id"], submission.json()["id"])

    def test_cfo_allocation_updates_both_dashboards_after_handover_post(self):
        cfo_headers = self._auth(self.cfo_token)
        employee_headers = self._auth(self.employee_token)
        cfo_before = self.client.get("/api/cash/dashboard", headers=cfo_headers)
        employee_before = self.client.get("/api/cash/employee/dashboard", headers=employee_headers)
        self.assertEqual(cfo_before.status_code, 200, cfo_before.text)
        self.assertEqual(employee_before.status_code, 200, employee_before.text)

        created = self.client.post("/api/cash/allocations", headers={
            **cfo_headers, "Idempotency-Key": "cfo-dashboard-allocation-create",
        }, json={"employee_id": self.employee_id, "amount": "123.45", "allocation_type": "MONTHLY",
                "allocation_date": date.today().isoformat(), "description": "Dashboard allocation test"})
        self.assertEqual(created.status_code, 201, created.text)
        allocation_id = created.json()["id"]
        confirmed = self.client.post(f"/api/cash/allocations/{allocation_id}/confirm-handover", headers=cfo_headers)
        self.assertEqual(confirmed.status_code, 200, confirmed.text)
        self.assertEqual(confirmed.json()["status"], "ACKNOWLEDGED")
        posted = self.client.post(f"/api/cash/allocations/{allocation_id}/post", headers={
            **cfo_headers, "Idempotency-Key": "cfo-dashboard-allocation-post",
        })
        self.assertEqual(posted.status_code, 200, posted.text)
        self.assertEqual(posted.json()["status"], "POSTED")

        cfo_after = self.client.get("/api/cash/dashboard", headers=cfo_headers)
        employee_after = self.client.get("/api/cash/employee/dashboard", headers=employee_headers)
        self.assertEqual(cfo_after.status_code, 200, cfo_after.text)
        self.assertEqual(employee_after.status_code, 200, employee_after.text)
        self.assertEqual(cfo_after.json()["company_cash_balance"], "876.55")
        self.assertEqual(cfo_after.json()["employee_cash_balance"], "123.45")
        self.assertEqual(employee_after.json()["total_allocated"], "123.45")
        self.assertEqual(employee_after.json()["available_cash"], "123.45")

    def test_employee_cash_request_approval_and_actual_disbursement_e2e(self):
        self.assertEqual(self.client.get("/api/cash/employee/dashboard",
                                         headers=self._auth(self.cfo_token)).status_code, 403)
        self.assertEqual(self.client.get("/api/cash/employee/dashboard",
                                         headers=self._auth(self.employee_token)).status_code, 200)
        self.assertEqual(self.client.get("/api/cash/accounts/me",
                                         headers=self._auth(self.other_token)).status_code, 404)
        self.assertEqual(self.client.get("/api/cash/additional-cash-requests",
                                         headers=self._auth(self.employee_token)).status_code, 403)

        allocation = self.client.post("/api/cash/allocations", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "e2e-initial-allocation",
        }, json={"employee_id": self.employee_id, "amount": "300.00", "allocation_type": "INITIAL",
                 "allocation_date": date.today().isoformat()})
        self.assertEqual(allocation.status_code, 201, allocation.text)
        allocation_id = allocation.json()["id"]
        self.assertEqual(self.client.post(f"/api/cash/allocations/{allocation_id}/acknowledge",
                                          headers=self._auth(self.employee_token)).status_code, 200)
        posted = self.client.post(f"/api/cash/allocations/{allocation_id}/post", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "e2e-initial-post",
        })
        self.assertEqual(posted.status_code, 200, posted.text)
        employee_dashboard = self.client.get("/api/cash/employee/dashboard",
                                             headers=self._auth(self.employee_token))
        self.assertEqual(employee_dashboard.status_code, 200, employee_dashboard.text)
        self.assertEqual(employee_dashboard.json()["available_cash"], "300.00")

        expense = self.client.post("/api/cash/expenses", headers={
            **self._auth(self.employee_token), "Idempotency-Key": "e2e-expense-no-invoice",
        }, json={"cash_account_id": self.employee_account_id, "category_id": self.category_id,
                 "title": "Demo operating purchase", "amount": "40.00",
                 "purchase_date": date.today().isoformat()})
        self.assertEqual(expense.status_code, 201, expense.text)
        repeated_expense = self.client.post("/api/cash/expenses", headers={
            **self._auth(self.employee_token), "Idempotency-Key": "e2e-expense-no-invoice",
        }, json={"cash_account_id": self.employee_account_id, "category_id": self.category_id,
                 "title": "Demo operating purchase", "amount": "40.00",
                 "purchase_date": date.today().isoformat()})
        self.assertEqual(repeated_expense.status_code, 201, repeated_expense.text)
        self.assertEqual(repeated_expense.json()["id"], expense.json()["id"])
        excessive = self.client.post("/api/cash/expenses", headers={
            **self._auth(self.employee_token), "Idempotency-Key": "e2e-excess-expense",
        }, json={"cash_account_id": self.employee_account_id, "category_id": self.category_id,
                 "title": "Too much", "amount": "261.00", "purchase_date": date.today().isoformat()})
        self.assertEqual(excessive.status_code, 409)
        self.assertEqual(self.client.get("/api/cash/expenses", headers=self._auth(self.cfo_token)).json()["total"], 1)
        self.assertEqual(self.client.get("/api/cash/employee/dashboard",
                                         headers=self._auth(self.employee_token)).json()["available_cash"], "260.00")
        balance_before_request = self.client.get("/api/cash/accounts/me",
                                                 headers=self._auth(self.employee_token)).json()["balance"]

        cash_request = self.client.post("/api/cash/additional-cash-requests", headers={
            **self._auth(self.employee_token), "Idempotency-Key": "e2e-additional-request",
        }, json={"requested_amount": "100.00", "reason": "Upcoming demo test purchases"})
        self.assertEqual(cash_request.status_code, 201, cash_request.text)
        request_id = cash_request.json()["id"]
        self.assertEqual(cash_request.json()["status"], "PENDING")
        duplicate_request = self.client.post("/api/cash/additional-cash-requests", headers={
            **self._auth(self.employee_token), "Idempotency-Key": "e2e-additional-request",
        }, json={"requested_amount": "100.00", "reason": "Upcoming demo test purchases"})
        self.assertEqual(duplicate_request.status_code, 201, duplicate_request.text)
        self.assertEqual(duplicate_request.json()["id"], request_id)
        self.assertEqual(self.client.get("/api/cash/additional-cash-requests/me",
                                         headers=self._auth(self.other_token)).json()["total"], 0)
        cfo_requests = self.client.get("/api/cash/additional-cash-requests",
                                       headers=self._auth(self.cfo_token))
        self.assertEqual(cfo_requests.status_code, 200, cfo_requests.text)
        self.assertEqual(cfo_requests.json()["items"][0]["current_cash_balance"], "260.00")
        self.assertEqual(self.client.post(f"/api/cash/additional-cash-requests/{request_id}/approve",
                                          headers=self._auth(self.employee_token), json={}).status_code, 403)
        approved = self.client.post(f"/api/cash/additional-cash-requests/{request_id}/approve",
                                    headers=self._auth(self.cfo_token),
                                    json={"approved_amount": "100.00", "decision_reason": "Approved for testing"})
        self.assertEqual(approved.status_code, 200, approved.text)
        self.assertEqual(approved.json()["status"], "APPROVED")
        self.assertEqual(self.client.get("/api/cash/accounts/me",
                                         headers=self._auth(self.employee_token)).json()["balance"], balance_before_request)
        too_much = self.client.post(f"/api/cash/additional-cash-requests/{request_id}/disburse",
                                    headers=self._auth(self.cfo_token),
                                    json={"actual_amount": "101.00", "handover_confirmed": True})
        self.assertEqual(too_much.status_code, 409)

        not_confirmed = self.client.post(f"/api/cash/additional-cash-requests/{request_id}/disburse",
                                         headers=self._auth(self.cfo_token),
                                         json={"actual_amount": "80.00", "handover_confirmed": False})
        self.assertEqual(not_confirmed.status_code, 409)
        disbursed = self.client.post(f"/api/cash/additional-cash-requests/{request_id}/disburse",
                                     headers=self._auth(self.cfo_token),
                                     json={"actual_amount": "80.00", "handover_confirmed": True})
        self.assertEqual(disbursed.status_code, 200, disbursed.text)
        self.assertEqual(disbursed.json()["status"], "DISBURSED")
        self.assertEqual(disbursed.json()["actual_disbursed_amount"], "80.00")
        self.assertEqual(self.client.get("/api/cash/employee/dashboard",
                                         headers=self._auth(self.employee_token)).json()["available_cash"], "340.00")
        repeated = self.client.post(f"/api/cash/additional-cash-requests/{request_id}/disburse",
                                    headers=self._auth(self.cfo_token),
                                    json={"actual_amount": "80.00", "handover_confirmed": True})
        self.assertEqual(repeated.status_code, 200, repeated.text)
        self.assertEqual(self.client.get("/api/cash/accounts/me",
                                         headers=self._auth(self.employee_token)).json()["balance"], "340.00")

        history = self.client.get("/api/cash/additional-cash-requests/me",
                                  headers=self._auth(self.employee_token))
        self.assertEqual(history.status_code, 200, history.text)
        self.assertEqual(history.json()["items"][0]["actual_disbursed_amount"], "80.00")
        self.assertEqual(self.client.get("/api/cash/transactions/me",
                                         headers=self._auth(self.employee_token)).status_code, 200)
        cfo_dashboard = self.client.get("/api/cash/dashboard", headers=self._auth(self.cfo_token)).json()
        self.assertEqual(cfo_dashboard["company_cash_balance"], "620.00")
        self.assertEqual(cfo_dashboard["total_recorded_expenses"], "40.00")
        employee_balance = self.client.get("/api/cash/accounts/me",
                                           headers=self._auth(self.employee_token)).json()["balance"]
        self.assertEqual(employee_balance, "340.00")

        balances = self.client.get("/api/cash/transactions", headers=self._auth(self.cfo_token))
        self.assertEqual(balances.status_code, 200, balances.text)
        for transaction in balances.json()["items"]:
            debit = sum(Decimal(entry["amount"]) for entry in transaction["entries"] if entry["entry_type"] == "DEBIT")
            credit = sum(Decimal(entry["amount"]) for entry in transaction["entries"] if entry["entry_type"] == "CREDIT")
            self.assertEqual(debit, credit)

    def test_rejected_additional_cash_request_cannot_be_disbursed(self):
        request = self.client.post("/api/cash/additional-cash-requests", headers={
            **self._auth(self.employee_token), "Idempotency-Key": "e2e-request-rejected",
        }, json={"requested_amount": "25.00", "reason": "Test a rejected request"})
        self.assertEqual(request.status_code, 201, request.text)
        rejected = self.client.post(f"/api/cash/additional-cash-requests/{request.json()['id']}/reject",
                                    headers=self._auth(self.cfo_token), json={"reason": "Not approved"})
        self.assertEqual(rejected.status_code, 200, rejected.text)
        denied = self.client.post(f"/api/cash/additional-cash-requests/{request.json()['id']}/disburse",
                                  headers=self._auth(self.cfo_token),
                                  json={"actual_amount": "10.00", "handover_confirmed": True})
        self.assertEqual(denied.status_code, 409)

    def test_additional_request_invoice_is_optional_private_and_owner_scoped(self):
        request = self.client.post("/api/cash/additional-cash-requests", headers={
            **self._auth(self.employee_token), "Idempotency-Key": "request-attachment-test",
        }, json={"requested_amount": "15.00", "reason": "Support document privacy check"})
        self.assertEqual(request.status_code, 201, request.text)
        request_id = request.json()["id"]
        attachments = self.client.get(f"/api/cash/additional-cash-requests/{request_id}/attachments",
                                      headers=self._auth(self.employee_token))
        self.assertEqual(attachments.status_code, 200, attachments.text)
        self.assertEqual(attachments.json(), [])
        upload = self.client.post(
            f"/api/cash/additional-cash-requests/{request_id}/attachments",
            headers={**self._auth(self.employee_token), "X-File-Name": "support.pdf",
                     "Content-Type": "application/pdf"},
            content=b"%PDF-1.7\nrequest proof test",
        )
        self.assertEqual(upload.status_code, 201, upload.text)
        attachment_id = upload.json()["id"]
        self.assertEqual(self.client.get(
            f"/api/cash/additional-cash-requests/{request_id}/attachments",
            headers=self._auth(self.other_token),
        ).status_code, 404)
        self.assertEqual(self.client.get(
            f"/api/cash/additional-cash-request-attachments/{attachment_id}/download",
            headers=self._auth(self.other_token),
        ).status_code, 404)
        cfo_download = self.client.get(
            f"/api/cash/additional-cash-request-attachments/{attachment_id}/download",
            headers=self._auth(self.cfo_token),
        )
        self.assertEqual(cfo_download.status_code, 200)
        self.assertEqual(cfo_download.content, b"%PDF-1.7\nrequest proof test")

    def test_invoice_upload_is_private_and_owner_scoped(self):
        allocation = self.client.post("/api/cash/allocations", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "allocation-api-key-2",
        }, json={"employee_id": self.employee_id, "amount": "100.00", "allocation_type": "INITIAL",
                 "allocation_date": date.today().isoformat()})
        self.assertEqual(allocation.status_code, 201, allocation.text)
        self.assertEqual(self.client.post(f"/api/cash/allocations/{allocation.json()['id']}/confirm-handover",
                                          headers=self._auth(self.cfo_token)).status_code, 200)
        self.client.post(f"/api/cash/allocations/{allocation.json()['id']}/post", headers={
            **self._auth(self.cfo_token), "Idempotency-Key": "allocation-post-2",
        })
        expense = self.client.post("/api/cash/expenses", headers={
            **self._auth(self.employee_token), "Idempotency-Key": "expense-file-key",
        }, json={"cash_account_id": self.employee_account_id, "category_id": self.category_id,
                 "title": "Invoice", "amount": "20.00", "purchase_date": date.today().isoformat()})
        self.assertEqual(expense.status_code, 201, expense.text)
        upload = self.client.post(
            f"/api/cash/expenses/{expense.json()['id']}/attachments",
            headers={**self._auth(self.employee_token), "X-File-Name": "invoice.pdf", "Content-Type": "application/pdf"},
            content=b"%PDF-1.7\nprivate invoice test",
        )
        self.assertEqual(upload.status_code, 201, upload.text)
        attachment_id = upload.json()["id"]
        stored_files = list(Path(self.storage_dir.name).iterdir())
        self.assertEqual(len(stored_files), 1)
        self.assertNotEqual(stored_files[0].name, upload.json()["file_name"])
        denied = self.client.get(f"/api/cash/attachments/{attachment_id}/download", headers=self._auth(self.other_token))
        self.assertEqual(denied.status_code, 404)
        unauthenticated = self.client.get(f"/api/cash/attachments/{attachment_id}/download")
        self.assertEqual(unauthenticated.status_code, 401)
        allowed = self.client.get(f"/api/cash/attachments/{attachment_id}/download", headers=self._auth(self.cfo_token))
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(allowed.content, b"%PDF-1.7\nprivate invoice test")

    def test_first_cfo_provisioning_is_one_time(self):
        separate = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(separate)
        try:
            with Session(separate) as db, db.begin():
                role = Role(name="CFO")
                db.add(role)
                db.flush()
                provision_first_cfo(db, username="first-cfo", email="first@example.test",
                                    password=secrets.token_urlsafe(18))
            with Session(separate) as db, db.begin():
                with self.assertRaisesRegex(ValueError, "already exists"):
                    provision_first_cfo(db, username="second-cfo", email="second@example.test",
                                        password=secrets.token_urlsafe(18))
        finally:
            separate.dispose()


if __name__ == "__main__":
    unittest.main()

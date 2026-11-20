import unittest
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import app.migrations as migrations

# Keep this integration test isolated from the local employee and finance database.
migrations.migrate_and_seed = lambda: None
from app.main import app
from app.database import Base, get_db
from app.models.hr import TaxDeclaration
from app.models.security import Role, User
from app.security import hash_password


class HrRequestWorkflowApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool,
        )

        @event.listens_for(self.engine, "connect")
        def enable_foreign_keys(connection, _record):
            connection.execute("PRAGMA foreign_keys=ON")

        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, expire_on_commit=False)
        employee_role = Role(name="EMPLOYEE")
        hr_role = Role(name="HR_OFFICER")
        dept_head_role = Role(name="DEPT_HEAD")
        self.employee = User(
            username="workflow-employee", email="workflow-employee@example.test",
            password_hash=hash_password("employee-workflow-test-password"),
            roles=[employee_role], is_active=True,
        )
        self.other = User(
            username="other-employee", email="other-workflow@example.test",
            password_hash=hash_password("other-workflow-test-password"),
            roles=[employee_role], is_active=True,
        )
        self.hr = User(
            username="workflow-hr", email="workflow-hr@example.test",
            password_hash=hash_password("hr-workflow-test-password"),
            roles=[hr_role], is_active=True,
        )
        self.dept_head = User(
            username="workflow-dept-head", email="workflow-dept-head@example.test",
            password_hash=hash_password("dept-head-workflow-test-password"),
            roles=[dept_head_role], is_active=True,
        )
        self.db.add_all([self.employee, self.other, self.hr, self.dept_head])
        self.db.commit()

        def override_db():
            db = Session(self.engine, expire_on_commit=False)
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_db
        self.client = TestClient(app)
        self.employee_token = self._login("workflow-employee", "employee-workflow-test-password")
        self.other_token = self._login("other-employee", "other-workflow-test-password")
        self.hr_token = self._login("workflow-hr", "hr-workflow-test-password")
        self.dept_head_token = self._login("workflow-dept-head", "dept-head-workflow-test-password")

    def tearDown(self):
        app.dependency_overrides.pop(get_db, None)
        self.client.close()
        self.db.close()
        self.engine.dispose()

    def _login(self, username, password):
        response = self.client.post("/api/auth/login", json={"username_or_email": username, "password": password})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["access_token"]

    @staticmethod
    def _auth(token):
        return {"Authorization": f"Bearer {token}"}

    def test_leave_submission_is_shared_with_hr_and_review_updates_employee(self):
        payload = {
            "leave_type": "Annual Leave", "start_date": "2026-12-01", "end_date": "2026-12-03",
            "is_half_day": False, "reason": "Family commitment",
        }
        submitted = self.client.post("/api/hr/leave-requests", headers=self._auth(self.employee_token), json=payload)
        self.assertEqual(submitted.status_code, 201, submitted.text)
        request = submitted.json()
        self.assertEqual(request["employeeName"], "workflow-employee")
        self.assertEqual(request["totalDays"], 3)
        self.assertEqual(request["status"], "Pending Approval")

        hr_queue = self.client.get("/api/hr/leave-requests", headers=self._auth(self.hr_token))
        self.assertEqual(hr_queue.status_code, 200, hr_queue.text)
        self.assertEqual([row["id"] for row in hr_queue.json()], [request["id"]])
        other_queue = self.client.get("/api/hr/leave-requests", headers=self._auth(self.other_token))
        self.assertEqual(other_queue.json(), [])

        manager_review = self.client.patch(
            f"/api/hr/leave-requests/{request['id']}", headers=self._auth(self.dept_head_token),
            json={"status": "Approved"},
        )
        self.assertEqual(manager_review.status_code, 403)

        reviewed = self.client.patch(
            f"/api/hr/leave-requests/{request['id']}", headers=self._auth(self.hr_token),
            json={"status": "Approved"},
        )
        self.assertEqual(reviewed.status_code, 200, reviewed.text)
        self.assertEqual(reviewed.json()["status"], "Approved")
        self.assertEqual(reviewed.json()["approvedBy"], "workflow-hr")

    def test_attendance_check_in_and_out_are_saved_and_visible_to_hr(self):
        checked_in = self.client.post(
            "/api/hr/attendance/check-in", headers=self._auth(self.employee_token),
            json={"location": "Lahore HQ"},
        )
        self.assertEqual(checked_in.status_code, 201, checked_in.text)
        self.assertEqual(checked_in.json()["checkOut"], "--:--")
        duplicate = self.client.post(
            "/api/hr/attendance/check-in", headers=self._auth(self.employee_token),
            json={"location": "Lahore HQ"},
        )
        self.assertEqual(duplicate.status_code, 409)

        hr_rows = self.client.get("/api/hr/attendance", headers=self._auth(self.hr_token))
        self.assertEqual(hr_rows.status_code, 200, hr_rows.text)
        self.assertEqual(hr_rows.json()[0]["employeeName"], "workflow-employee")

        checked_out = self.client.post("/api/hr/attendance/check-out", headers=self._auth(self.employee_token))
        self.assertEqual(checked_out.status_code, 200, checked_out.text)
        self.assertNotEqual(checked_out.json()["checkOut"], "--:--")
        refreshed = self.client.get("/api/hr/attendance", headers=self._auth(self.hr_token))
        self.assertEqual(refreshed.json()[0]["checkOut"], checked_out.json()["checkOut"])

    def test_helpdesk_expense_and_travel_submissions_are_shared_with_hr(self):
        ticket = self.client.post(
            "/api/hr/helpdesk/tickets", headers=self._auth(self.employee_token),
            json={"category": "General Query", "subject": "Staff question", "description": "Please contact me."},
        )
        self.assertEqual(ticket.status_code, 201, ticket.text)
        self.assertEqual(ticket.json()["employeeName"], "workflow-employee")
        start_work = self.client.patch(
            f"/api/hr/helpdesk/tickets/{ticket.json()['id']}", headers=self._auth(self.hr_token),
            json={"status": "In Progress", "resolution_note": "HR is reviewing this request."},
        )
        self.assertEqual(start_work.status_code, 200, start_work.text)
        self.assertEqual(start_work.json()["status"], "In Progress")
        employee_ticket = self.client.get("/api/hr/helpdesk/tickets", headers=self._auth(self.employee_token))
        self.assertEqual(employee_ticket.json()[0]["resolutionNote"], "HR is reviewing this request.")
        resolved = self.client.patch(
            f"/api/hr/helpdesk/tickets/{ticket.json()['id']}", headers=self._auth(self.hr_token),
            json={"status": "Resolved", "resolution_note": "Your request has been addressed."},
        )
        self.assertEqual(resolved.status_code, 200, resolved.text)
        self.assertEqual(resolved.json()["status"], "Resolved")

        expense = self.client.post(
            "/api/hr/expense-claims", headers=self._auth(self.employee_token),
            json={"expense_date": "2026-11-20", "category": "Meals", "amount": "750.00",
                  "description": "Meal during site visit", "has_receipt": True, "receipt_name": "meal.pdf"},
        )
        self.assertEqual(expense.status_code, 201, expense.text)
        self.assertEqual(expense.json()["status"], "Submitted")

        travel = self.client.post(
            "/api/hr/travel-requests", headers=self._auth(self.employee_token),
            json={"destination": "Karachi", "start_date": "2026-12-02", "end_date": "2026-12-03",
                  "purpose": "Plant visit", "estimated_expense": "45000", "advance_requested": "25000"},
        )
        self.assertEqual(travel.status_code, 201, travel.text)
        self.assertEqual(travel.json()["status"], "Pending Approval")

        for path, expected_id in (
            ("/api/hr/helpdesk/tickets", ticket.json()["id"]),
            ("/api/hr/expense-claims", expense.json()["id"]),
            ("/api/hr/travel-requests", travel.json()["id"]),
        ):
            response = self.client.get(path, headers=self._auth(self.hr_token))
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual([row["id"] for row in response.json()], [expected_id])

    def test_hr_portal_records_persist_for_hr_and_are_not_exposed_to_employee(self):
        payload = [{"id": "job-test", "title": "Maintenance Technician", "status": "Active"}]
        saved = self.client.put(
            "/api/hr/portal-data/jobs", headers=self._auth(self.hr_token), json={"payload": payload},
        )
        self.assertEqual(saved.status_code, 200, saved.text)
        self.assertEqual(saved.json(), payload)
        loaded = self.client.get("/api/hr/portal-data/jobs", headers=self._auth(self.hr_token))
        self.assertEqual(loaded.status_code, 200, loaded.text)
        self.assertEqual(loaded.json()["payload"], payload)
        denied = self.client.get("/api/hr/portal-data/jobs", headers=self._auth(self.employee_token))
        self.assertEqual(denied.status_code, 403)

    def test_hr_can_review_tax_proof_and_employee_sees_decision(self):
        declaration = TaxDeclaration(
            employee_id=self.employee.id, employee_name=self.employee.username, fiscal_year="FY 2026-27",
            category="Charity / Donation", declared_amount=Decimal("30000"),
            proof_document="donation.pdf", file_path="proof-test", file_type="application/pdf",
            file_size=10, file_hash="a" * 64,
        )
        self.db.add(declaration)
        self.db.commit()

        reviewed = self.client.patch(
            f"/api/hr/tax-declarations/{declaration.id}", headers=self._auth(self.hr_token),
            json={"status": "Verified", "verified_amount": "27500", "note": "Verified against receipt."},
        )
        self.assertEqual(reviewed.status_code, 200, reviewed.text)
        self.assertEqual(reviewed.json()["verifiedAmount"], 27500.0)
        self.assertEqual(reviewed.json()["verificationNote"], "Verified against receipt.")

        employee_rows = self.client.get("/api/hr/tax-declarations", headers=self._auth(self.employee_token))
        self.assertEqual(employee_rows.json()[0]["status"], "Verified")


if __name__ == "__main__":
    unittest.main()

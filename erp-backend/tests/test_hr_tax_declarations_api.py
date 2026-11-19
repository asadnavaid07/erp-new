import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import app.migrations as migrations

# Importing the production app normally runs its database migrations. These
# focused API tests use an isolated SQLite database and must not touch the app DB.
migrations.migrate_and_seed = lambda: None
from app.main import app
from app.database import Base, get_db
from app.models.security import Role, User
from app.security import hash_password
from app.services import file_storage


class HrTaxDeclarationApiTests(unittest.TestCase):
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
        admin_role = Role(name="ADMIN")
        other_role = Role(name="SALES_EMPLOYEE")
        viewer_role = Role(name="SUPPORT_VIEWER")
        self.employee = User(username="tax-employee", email="tax-employee@example.test",
                             password_hash=hash_password("employee-test-password"), roles=[employee_role], is_active=True)
        self.hr = User(username="tax-hr", email="tax-hr@example.test",
                       password_hash=hash_password("hr-admin-test-password"), roles=[admin_role], is_active=True)
        self.other = User(username="other-employee", email="other@example.test",
                          password_hash=hash_password("other-test-password"), roles=[other_role], is_active=True)
        self.viewer = User(username="support-viewer", email="viewer@example.test",
                           password_hash=hash_password("viewer-test-password"), roles=[viewer_role], is_active=True)
        self.db.add_all([self.employee, self.hr, self.other, self.viewer])
        self.db.commit()

        def override_db():
            db = Session(self.engine, expire_on_commit=False)
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_db
        self.client = TestClient(app)
        self.storage_dir = tempfile.TemporaryDirectory()
        self.old_storage_root = file_storage.STORAGE_ROOT
        self.old_max_size = file_storage.MAX_ATTACHMENT_BYTES
        file_storage.STORAGE_ROOT = Path(self.storage_dir.name)
        self.file_storage = file_storage
        self.employee_token = self._login("tax-employee", "employee-test-password")
        self.hr_token = self._login("tax-hr", "hr-admin-test-password")
        self.other_token = self._login("other-employee", "other-test-password")
        self.viewer_token = self._login("support-viewer", "viewer-test-password")

    def tearDown(self):
        file_storage.STORAGE_ROOT = self.old_storage_root
        file_storage.MAX_ATTACHMENT_BYTES = self.old_max_size
        app.dependency_overrides.pop(get_db, None)
        self.client.close()
        self.db.close()
        self.engine.dispose()
        self.storage_dir.cleanup()

    def _login(self, username, password):
        response = self.client.post("/api/auth/login", json={"username_or_email": username, "password": password})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["access_token"]

    @staticmethod
    def _auth(token):
        return {"Authorization": f"Bearer {token}"}

    def _submit(self, token=None, **overrides):
        params = {"category": "Charity / Donation", "amount": "25000.50", "fiscal_year": "FY 2026-27"}
        params.update(overrides.pop("params", {}))
        headers = {"X-File-Name": "donation-receipt.pdf", "Content-Type": "application/pdf"}
        headers.update(overrides.pop("headers", {}))
        headers.update(self._auth(token) if token else {})
        content = overrides.pop("content", b"%PDF-1.7\nsynthetic test receipt")
        return self.client.post("/api/hr/tax-declarations", params=params, headers=headers, content=content)

    def test_employee_submit_duplicate_invalid_file_and_owner_access(self):
        self.assertEqual(self.client.get("/api/hr/tax-declarations").status_code, 401)
        self.assertEqual(self._submit().status_code, 401)

        created = self._submit(self.employee_token)
        self.assertEqual(created.status_code, 201, created.text)
        declaration = created.json()
        self.assertEqual(declaration["employeeName"], "tax-employee")
        self.assertEqual(declaration["declaredAmount"], 25000.5)
        self.assertEqual(declaration["status"], "Pending")
        self.assertEqual(len(list(Path(self.storage_dir.name).iterdir())), 1)

        own_list = self.client.get("/api/hr/tax-declarations", headers=self._auth(self.employee_token))
        self.assertEqual(own_list.status_code, 200)
        self.assertEqual([row["id"] for row in own_list.json()], [declaration["id"]])
        self.assertEqual(self.client.get("/api/hr/tax-declarations", headers=self._auth(self.other_token)).json(), [])

        duplicate = self._submit(self.employee_token)
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(len(list(Path(self.storage_dir.name).iterdir())), 1)

        bad_signature = self._submit(self.employee_token, content=b"not a PDF")
        self.assertEqual(bad_signature.status_code, 415)
        bad_type = self._submit(self.employee_token, headers={"Content-Type": "text/plain"})
        self.assertEqual(bad_type.status_code, 415)
        bad_amount = self._submit(self.employee_token, params={"amount": "-1"})
        self.assertEqual(bad_amount.status_code, 422)
        bad_category = self._submit(self.employee_token, params={"category": "Other"})
        self.assertEqual(bad_category.status_code, 422)
        bad_year = self._submit(self.employee_token, params={"fiscal_year": "2026/27"})
        self.assertEqual(bad_year.status_code, 422)

        denied = self.client.get(
            f"/api/hr/tax-declarations/{declaration['id']}/proof", headers=self._auth(self.other_token),
        )
        self.assertEqual(denied.status_code, 404)
        downloaded = self.client.get(
            f"/api/hr/tax-declarations/{declaration['id']}/proof", headers=self._auth(self.employee_token),
        )
        self.assertEqual(downloaded.status_code, 200)
        self.assertEqual(downloaded.content, b"%PDF-1.7\nsynthetic test receipt")

    def test_hr_can_review_list_and_download_but_employee_role_is_required_for_submission(self):
        created = self._submit(self.employee_token)
        declaration_id = created.json()["id"]
        hr_list = self.client.get("/api/hr/tax-declarations", headers=self._auth(self.hr_token))
        self.assertEqual(hr_list.status_code, 200)
        self.assertEqual([row["id"] for row in hr_list.json()], [declaration_id])

        hr_download = self.client.get(
            f"/api/hr/tax-declarations/{declaration_id}/proof", headers=self._auth(self.hr_token),
        )
        self.assertEqual(hr_download.status_code, 200)
        self.assertEqual(hr_download.content, b"%PDF-1.7\nsynthetic test receipt")

    def test_size_limit_and_jpg_upload(self):
        self.file_storage.MAX_ATTACHMENT_BYTES = 32
        too_large = self._submit(self.employee_token, content=b"%PDF-1.7\n" + b"x" * 80)
        self.assertEqual(too_large.status_code, 413)
        self.file_storage.MAX_ATTACHMENT_BYTES = self.old_max_size

        jpg = self.client.post(
            "/api/hr/tax-declarations",
            params={"category": "Voluntary PF", "amount": "1000", "fiscal_year": "FY 2026-27"},
            headers={**self._auth(self.employee_token), "X-File-Name": "pension.jpg", "Content-Type": "image/jpeg"},
            content=b"\xff\xd8\xff\xe0synthetic jpg receipt",
        )
        self.assertEqual(jpg.status_code, 201, jpg.text)
        self.assertEqual(jpg.json()["proofDocument"], "pension.jpg")

    def test_employee_helpdesk_ticket_is_visible_to_hr_and_private_from_other_staff(self):
        ticket_payload = {
            "category": "Payroll & Tax", "subject": "Payslip question",
            "description": "Please check the allowance amount on my latest payslip.", "priority": "High",
        }
        self.assertEqual(self.client.get("/api/hr/helpdesk/tickets").status_code, 401)
        denied = self.client.post("/api/hr/helpdesk/tickets", headers=self._auth(self.viewer_token), json=ticket_payload)
        self.assertEqual(denied.status_code, 403)

        submitted = self.client.post(
            "/api/hr/helpdesk/tickets", headers=self._auth(self.employee_token), json=ticket_payload,
        )
        self.assertEqual(submitted.status_code, 201, submitted.text)
        ticket = submitted.json()
        self.assertTrue(ticket["ticketNo"].startswith("HD-"))
        self.assertEqual(ticket["employeeName"], "tax-employee")
        self.assertEqual(ticket["status"], "Open")

        employee_queue = self.client.get("/api/hr/helpdesk/tickets", headers=self._auth(self.employee_token))
        self.assertEqual([row["id"] for row in employee_queue.json()], [ticket["id"]])
        other_queue = self.client.get("/api/hr/helpdesk/tickets", headers=self._auth(self.other_token))
        self.assertEqual(other_queue.json(), [])
        hr_queue = self.client.get("/api/hr/helpdesk/tickets", headers=self._auth(self.hr_token))
        self.assertEqual([row["id"] for row in hr_queue.json()], [ticket["id"]])

        invalid = self.client.post(
            "/api/hr/helpdesk/tickets", headers=self._auth(self.employee_token),
            json={**ticket_payload, "priority": "Critical"},
        )
        self.assertEqual(invalid.status_code, 422)


if __name__ == "__main__":
    unittest.main()

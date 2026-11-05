"""Exercise CRM business rules through HTTP against an isolated, file-backed DB."""
import csv
import io
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.crm.api import router
from app.crm.models import CRMRecord, CRMEvent, CRMEmailIdentity
from app.database import Base, get_db
from app.api.assets import router as assets_router
from app.models.asset import Asset


class CRMTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.url = f"sqlite:///{Path(self.temp.name) / 'crm-test.db'}"
        self.engine = create_engine(self.url, connect_args={"check_same_thread": False})
        Base.metadata.create_all(self.engine)
        self.sessions = sessionmaker(bind=self.engine)
        self.app = FastAPI()
        self.app.include_router(router)
        self.app.include_router(assets_router)
        def database():
            with self.sessions() as session:
                yield session
        self.app.dependency_overrides[get_db] = database
        self.client = TestClient(self.app)
        self.company = "Test Company"

    def tearDown(self):
        self.client.close()
        self.engine.dispose()
        self.temp.cleanup()

    def call(self, method, path, body=None, company=None, **params):
        return self.client.request(method, "/api/crm" + path,
                   params={"company": company or self.company, **params}, json=body)

    def create(self, kind="lead", title="Example enquiry", data=None, **kwargs):
        response = self.call("POST", "/records/" + kind,
                    {"title": title, "data": data or {}, **kwargs})
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def customer(self):
        return self.create("customer", "Example customer", {"customer_type": "Company"})

    def payload(self, row, **changes):
        payload = {k: row[k] for k in ["title", "status", "owner", "next_action", "due_date", "party_id", "data", "version"]}
        payload.update(changes)
        return payload

    def test_sales_journey_persists_and_preserves_relationships(self):
        lead = self.create(data={"email": "person@example.com", "qualification_status": "Qualified", "phone": "+92 123"}, owner="Sales rep")
        deal_response = self.call("POST", f'/record/{lead["id"]}/create-deal', {"version": lead["version"]})
        self.assertEqual(deal_response.status_code, 201, deal_response.text)
        deal = deal_response.json()
        self.assertEqual(deal["party_id"], lead["id"])
        fresh_lead = self.call("GET", f'/record/{lead["id"]}').json()["record"]
        self.assertEqual(fresh_lead["status"], "Opportunity")
        response = self.call("POST", f'/record/{lead["id"]}/create-customer', {"version": fresh_lead["version"]})
        self.assertEqual(response.status_code, 201, response.text)
        customer = response.json()
        self.assertEqual(customer["data"]["email"], "person@example.com")
        self.assertEqual(self.call("GET", f'/record/{lead["id"]}').json()["record"]["status"], "Opportunity")
        activity = self.create("activity", "Discuss requirements", {"activity_type": "Call"}, party_id=customer["id"], due_date=str(date.today()))
        detail = self.call("GET", f'/record/{customer["id"]}').json()
        self.assertIn(activity["id"], [r["id"] for r in detail["related"]])
        self.assertIn(deal["id"], [r["id"] for r in detail["related"]])
        # A fresh connection to the same file sees all records and history.
        self.engine.dispose()
        fresh_engine = create_engine(self.url)
        with fresh_engine.connect() as connection:
            self.assertEqual(connection.exec_driver_sql("SELECT COUNT(*) FROM crm_records").scalar(), 4)
            self.assertGreaterEqual(connection.exec_driver_sql("SELECT COUNT(*) FROM crm_events").scalar(), 7)
        fresh_engine.dispose()

    def test_unqualified_and_duplicate_deal_creation_are_rejected(self):
        lead = self.create(data={"qualification_status": "Unqualified"})
        self.assertEqual(self.call("POST", f'/record/{lead["id"]}/create-deal', {"version": 1}).status_code, 422)
        response = self.call("PUT", f'/record/{lead["id"]}', self.payload(lead, data={"qualification_status": "Qualified"}))
        self.assertEqual(response.status_code, 200, response.text)
        lead = response.json()
        self.assertEqual(self.call("POST", f'/record/{lead["id"]}/create-deal', {"version": lead["version"]}).status_code, 201)
        fresh = self.call("GET", f'/record/{lead["id"]}').json()["record"]
        self.assertEqual(self.call("POST", f'/record/{lead["id"]}/create-deal', {"version": fresh["version"]}).status_code, 409)

    def test_duplicate_emails_and_configurable_lead_policy(self):
        lead = self.create(data={"email": "Person@Example.com"})
        response = self.call("POST", "/records/lead", {"title": "Duplicate", "data": {"email": " person@example.com "}})
        self.assertEqual(response.status_code, 409)
        self.create("crm-settings", "CRM settings", {"allow_duplicate_lead_emails": True, "default_currency": "USD"})
        self.create(title="Allowed second enquiry", data={"email": "person@example.com"})
        self.assertEqual(self.call("POST", "/records/crm-settings", {"title": "Second settings"}).status_code, 409)
        self.assertEqual(self.call("POST", "/records/lead", {"title": "Bad email", "data": {"email": "bad"}}).status_code, 422)

    def test_company_boundaries_apply_to_reads_updates_and_links(self):
        row = self.create()
        self.assertEqual(self.call("GET", f'/record/{row["id"]}', company="Other Company").status_code, 404)
        self.assertEqual(self.call("PUT", f'/record/{row["id"]}', self.payload(row), company="Other Company").status_code, 404)
        response = self.call("POST", "/records/opportunity", {"title": "Wrong company", "party_id": row["id"], "data": {"amount": "100", "currency": "USD"}}, company="Other Company")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(self.call("GET", "/summary", company="Other Company").json()["counts"]["leads"], 0)
        self.assertEqual(self.client.get('/api/crm/summary').status_code, 422)

    def test_version_conflict_prevents_lost_update(self):
        row = self.create()
        changed = self.call("PUT", f'/record/{row["id"]}', self.payload(row, title="First editor"))
        self.assertEqual(changed.status_code, 200, changed.text)
        stale = self.call("PUT", f'/record/{row["id"]}', self.payload(row, title="Second editor"))
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(self.call("GET", f'/record/{row["id"]}').json()["record"]["title"], "First editor")

    def test_archive_restore_and_referential_integrity(self):
        customer = self.customer()
        activity = self.create("activity", "Follow up", {"activity_type": "Call"}, party_id=customer["id"])
        self.assertEqual(self.call("POST", f'/record/{customer["id"]}/archive', {"version": 1}).status_code, 409)
        archived = self.call("POST", f'/record/{activity["id"]}/archive', {"version": 1})
        self.assertEqual(archived.status_code, 200, archived.text)
        self.assertTrue(archived.json()["archived"])
        self.assertEqual(self.call("GET", "/records/activity").json()["total"], 0)
        self.assertEqual(self.call("GET", "/records/activity", archived="true").json()["total"], 1)
        self.assertEqual(self.call("POST", f'/record/{customer["id"]}/archive', {"version": 1}).status_code, 200)
        self.assertEqual(self.call("POST", f'/record/{activity["id"]}/archive', {"version": 2}).status_code, 409)
        self.assertEqual(self.call("POST", f'/record/{customer["id"]}/archive', {"version": 2}).status_code, 200)
        restored = self.call("POST", f'/record/{activity["id"]}/archive', {"version": 2})
        self.assertEqual(restored.status_code, 200, restored.text)
        self.assertFalse(restored.json()["archived"])

    def test_service_resolution_and_history(self):
        customer = self.customer()
        row = self.create("service-request", "Customer needs help", {"description": "Cannot use product", "priority": "High"}, party_id=customer["id"])
        self.assertEqual(self.call("PUT", f'/record/{row["id"]}', self.payload(row, status="Resolved")).status_code, 422)
        resolved = self.call("PUT", f'/record/{row["id"]}', self.payload(row, status="Resolved", data={**row["data"], "resolution": "Explained setup"}))
        self.assertEqual(resolved.status_code, 200, resolved.text)
        self.assertEqual(self.call("GET", "/summary").json()["counts"]["service"], 0)
        self.assertTrue(any("Resolved" in e["detail"] for e in self.call("GET", f'/record/{row["id"]}').json()["events"]))

    def test_document_status_is_separate_from_stage_and_amounts_are_validated(self):
        customer = self.customer()
        data = {"amount": "100.25", "currency": "USD", "sales_stage": "Negotiation", "probability": "75"}
        row = self.create("opportunity", "Potential sale", data, party_id=customer["id"])
        self.assertEqual(row["status"], "Open")
        for invalid in [{"amount": "-1"}, {"amount": "1.001"}, {"amount": "NaN"}, {"probability": "101"}]:
            self.assertEqual(self.call("PUT", f'/record/{row["id"]}', self.payload(row, data={**data, **invalid})).status_code, 422)
        self.assertEqual(self.call("PUT", f'/record/{row["id"]}', self.payload(row, status="Converted")).status_code, 422)
        self.assertEqual(self.call("PUT", f'/record/{row["id"]}', self.payload(row, status="Lost")).status_code, 422)
        lost = self.call("PUT", f'/record/{row["id"]}', self.payload(row, status="Lost", data={**data, "lost_reason": "Budget"}))
        self.assertEqual(lost.status_code, 200, lost.text)

    def test_submitted_maintenance_is_immutable_and_can_be_cancelled(self):
        customer = self.customer()
        row = self.create("maintenance-visit", "Visit", {"visit_date": str(date.today()), "maintenance_type": "Unscheduled", "completion_status": "Fully Completed", "item": "Equipment", "work_done": "Checked"}, party_id=customer["id"])
        submitted = self.call("PUT", f'/record/{row["id"]}', self.payload(row, status="Submitted"))
        self.assertEqual(submitted.status_code, 200, submitted.text)
        row = submitted.json()
        self.assertEqual(self.call("PUT", f'/record/{row["id"]}', self.payload(row, title="Changed")).status_code, 422)
        self.assertEqual(self.call("POST", f'/record/{row["id"]}/archive', {"version": row["version"]}).status_code, 422)
        cancelled = self.call("PUT", f'/record/{row["id"]}', self.payload(row, status="Cancelled"))
        self.assertEqual(cancelled.status_code, 200, cancelled.text)
        self.assertEqual(self.call("PUT", f'/record/{row["id"]}', self.payload(cancelled.json(), status="Draft")).status_code, 422)

    def test_won_outcome_does_not_fake_an_order_conversion(self):
        customer = self.customer()
        row = self.create("opportunity", "Accepted proposal", {"amount": "1200", "currency": "USD", "outcome": "In progress"}, party_id=customer["id"])
        response = self.call("PUT", f'/record/{row["id"]}', self.payload(row, data={**row["data"], "outcome": "Won"}))
        self.assertEqual(response.status_code, 422)
        won = self.call("PUT", f'/record/{row["id"]}', self.payload(row, status="Closed", data={**row["data"], "outcome": "Won", "lost_reason": "Customer accepted proposal"}))
        self.assertEqual(won.status_code, 200, won.text)
        self.assertEqual(won.json()["status"], "Closed")
        self.assertEqual(won.json()["data"]["outcome"], "Won")
        self.assertEqual(self.call("GET", "/summary").json()["counts"]["deals"], 0)

    def test_maintenance_dates_and_missing_required_fields(self):
        customer = self.customer()
        data = {"start_date": "2026-11-01", "end_date": "2026-11-30", "items": [{"item": "Equipment", "scheduled_date": "2026-12-01"}]}
        self.assertEqual(self.call("POST", "/records/maintenance-schedule", {"title": "Schedule", "party_id": customer["id"], "data": data}).status_code, 422)
        data["items"][0]["scheduled_date"] = "2026-11-15"
        self.create("maintenance-schedule", "Schedule", data, party_id=customer["id"])
        self.assertEqual(self.call("POST", "/records/customer", {"title": "Missing type"}).status_code, 422)

    def test_real_summary_keeps_currencies_separate(self):
        customer = self.customer()
        for currency, value in [("PKR", "1000.50"), ("USD", "200.10")]:
            self.create("opportunity", currency + " deal", {"amount": value, "currency": currency, "probability": "50"}, party_id=customer["id"])
        self.create(owner="Agent", due_date=str(date.today() - timedelta(days=1)), next_action="Call")
        summary = self.call("GET", "/summary").json()
        self.assertEqual(summary["pipeline"], {"PKR": "1000.50", "USD": "200.10"})
        self.assertEqual(summary["weighted"], {"PKR": "500.25", "USD": "100.05"})
        self.assertEqual(summary["counts"]["overdue"], 1)
        self.assertEqual(len(summary["followups"]), 1)

    def test_search_pagination_export_and_literal_wildcards(self):
        self.create(title='=HYPERLINK("example")')
        self.create(title="100% satisfied")
        self.create(title="Other enquiry")
        self.assertEqual(self.call("GET", "/records/lead", limit=2).json()["total"], 3)
        self.assertEqual(len(self.call("GET", "/records/lead", limit=2, offset=2).json()["items"]), 1)
        self.assertEqual(self.call("GET", "/records/lead", search="%").json()["total"], 1)
        exported = self.call("GET", "/export/lead")
        self.assertEqual(exported.status_code, 200)
        lines = list(csv.reader(io.StringIO(exported.text.lstrip('\ufeff'))))
        self.assertEqual(len(lines), 4)
        self.assertTrue(lines[1][1].startswith("'="))

    def test_auxiliary_records_and_manual_message_drafts(self):
        self.create("campaign", "Website launch", {"start_date": "2026-11-01", "end_date": "2026-12-01"}, status="Planned")
        self.create("email-campaign", "Launch email", {"campaign": "Website launch", "start_date": "2026-11-05", "recipients": "person@example.com"})
        self.create("sms-center", "Reminder", {"recipients": "+92123", "message": "Hello"})
        self.assertEqual(self.call("POST", "/records/sms-center", {"title": "Pretend sent", "status": "Sent", "data": {"recipients": "+92123", "message": "Hello"}}).status_code, 422)
        self.create("sales-stage", "Demo", {"probability": "25"})
        customer = self.customer()
        self.create("opportunity", "Demo deal", {"amount": "0", "currency": "PKR", "sales_stage": "Demo"}, party_id=customer["id"])

    def test_existing_assets_api_still_works(self):
        response = self.client.post('/api/assets/', json={"asset_name": "Test asset", "asset_category": "Equipment", "location": "Office", "gross_purchase_amount": "200"})
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(len(self.client.get('/api/assets/').json()), 1)
        self.assertEqual(self.call("GET", "/summary").json()["counts"]["leads"], 0)


if __name__ == '__main__':
    unittest.main()

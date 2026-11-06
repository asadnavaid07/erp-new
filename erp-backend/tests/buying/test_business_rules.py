"""Additional acceptance checks for the Buying HTTP API, using pytest fixtures."""
import csv
import io
import importlib.util
from datetime import datetime, timedelta
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.buying.models import BuyingPosting, BuyingRecord
from app.models.security import AuthSession, User
from app.database import get_db


@pytest.mark.accounting
@pytest.mark.parametrize("qty,rate,discount,tax,net,tax_total,total", [
    ("1", "0.005", "0", "0", "0.01", "0.00", "0.01"),
    ("1", "0.05", "0", "10", "0.05", "0.01", "0.06"),
    ("3", "19.995", "12.5", "17", "52.49", "8.92", "61.41"),
    ("0.125", "800", "0", "18", "100.00", "18.00", "118.00"),
    ("10", "100", "100", "18", "0.00", "0.00", "0.00"),
], ids=["half-cent-up", "tax-half-cent-up", "discount-before-tax", "fractional-uom", "fully-discounted"])
def test_money_is_rounded_per_line_on_server(buying, qty, rate, discount, tax, net, tax_total, total):
    row = buying.create("purchase-order", data=buying.common(supplier_id=buying.supplier["id"]),
        items=[buying.line(qty=qty, rate=rate, discount=discount, tax=tax)])
    assert row["net_total"] == net
    assert row["tax_total"] == tax_total
    assert row["grand_total"] == total


@pytest.mark.accounting
def test_two_half_cent_lines_are_rounded_before_the_document_sum(buying):
    other = buying.create("item", dict(item_code="SECOND", group_id=buying.group["id"], uom="Kg", is_stock_item=True))
    row = buying.create("purchase-order", data=buying.common(supplier_id=buying.supplier["id"]), items=[
        buying.line(qty="1", rate="0.005", discount="0", tax="0"),
        buying.line(item_id=other["id"], qty="1", rate="0.005", discount="0", tax="0"),
    ])
    assert row["grand_total"] == "0.02"


@pytest.mark.validation
@pytest.mark.parametrize("field,value", [
    ("qty", "0"), ("qty", "-1"), ("qty", "NaN"), ("qty", "Infinity"),
    ("qty", "0.0000001"), ("qty", True), ("qty", None),
    ("rate", "-0.01"), ("rate", "0.00001"), ("rate", "Infinity"),
    ("discount", "-1"), ("discount", "100.0001"), ("tax", "-1"), ("tax", "100.0001"),
])
def test_invalid_item_amounts_never_create_a_record(buying, db_engine, field, value):
    with Session(db_engine) as db:
        before = len(db.scalars(select(BuyingRecord)).all())
    response = buying.request("POST", "/records/purchase-order", dict(
        title="Must not be saved", data=buying.common(supplier_id=buying.supplier["id"]),
        items=[buying.line(**{field: value})]))
    assert response.status_code == 422, response.text
    with Session(db_engine) as db:
        assert len(db.scalars(select(BuyingRecord)).all()) == before
        assert not db.scalars(select(BuyingPosting)).all()


@pytest.mark.security
@pytest.mark.parametrize("path", ["/catalog", "/lookups", "/summary", "/records/supplier", "/report/purchase-analytics"])
def test_read_endpoints_require_a_session(buying, path):
    response = buying.request("GET", path, authenticate=False)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.security
@pytest.mark.parametrize("username,expected", [("cfo", 200), ("manager", 200), ("system", 200), ("buyer", 200), ("employee", 403), ("unprivileged", 403)])
def test_role_matrix_for_read_access(as_user, username, expected):
    actor = as_user(username)
    assert actor.request("GET", "/catalog").status_code == expected


@pytest.mark.security
@pytest.mark.parametrize("username,expected", [("cfo", 200), ("manager", 200), ("system", 200), ("buyer", 403)])
def test_role_matrix_for_submission(buying, as_user, username, expected):
    draft = buying.create("material-request", buying.common(), [buying.line()])
    actor = as_user(username)
    response = actor.request("POST", f'/record/{draft["id"]}/action', {"action": "submit", "version": draft["version"]})
    assert response.status_code == expected, response.text
    assert buying.fresh(draft)["docstatus"] == (1 if expected == 200 else 0)


@pytest.mark.security
@pytest.mark.parametrize("invalidate", ["expired", "revoked", "inactive-user", "removed-role"])
def test_existing_tokens_are_rechecked_on_every_request(buying, db_engine, invalidate):
    with Session(db_engine) as db:
        user = db.scalar(select(User).where(User.username == "cfo"))
        session = db.scalar(select(AuthSession).where(AuthSession.user_id == user.id))
        if invalidate == "expired":
            session.expires_at = datetime.utcnow() - timedelta(seconds=1)
        elif invalidate == "revoked":
            session.revoked_at = datetime.utcnow()
        elif invalidate == "inactive-user":
            user.is_active = False
        else:
            user.roles.clear()
        db.commit()
    assert buying.request("GET", "/summary").status_code == (403 if invalidate == "removed-role" else 401)


@pytest.mark.security
def test_logout_immediately_revokes_buying_access(buying):
    result = buying.client.post("/api/auth/logout", headers={"Authorization": "Bearer " + buying.token})
    assert result.status_code == 204
    assert buying.request("GET", "/catalog").status_code == 401


@pytest.mark.workflow
def test_fractional_receipts_preserve_the_exact_remaining_quantity(buying):
    order = buying.order(items=[buying.line(qty="1")])
    first = buying.act(order, "convert", target="purchase-receipt")
    items = buying.payload(first)["items"]
    items[0]["qty"] = "0.333333"
    buying.act(buying.save(first, items=items))
    second = buying.act(order, "convert", target="purchase-receipt")
    assert Decimal(second["items"][0]["qty"]) == Decimal("0.666667")
    buying.act(second)
    balance = buying.request("GET", "/report/stock-balance").json()["rows"][0]
    assert Decimal(balance["received_balance"]) == Decimal("1")


@pytest.mark.validation
def test_uninvited_supplier_cannot_answer_an_rfq(buying):
    rfq = buying.act(buying.create("request-for-quotation", buying.common(supplier_ids=[buying.supplier["id"]]), [buying.line()]))
    quote = buying.act(rfq, "convert", target="supplier-quotation")
    other = buying.create("supplier", {"supplier_type": "Company"})
    payload = buying.payload(quote)
    payload["data"]["supplier_id"] = other["id"]
    response = buying.request("PUT", f'/record/{quote["id"]}', payload)
    assert response.status_code == 422
    assert "invited" in response.json()["detail"]


@pytest.mark.validation
def test_expired_quotation_cannot_become_an_approved_order(buying):
    quote = buying.act(buying.create("supplier-quotation", buying.common(
        date="2026-10-01", required_by="2026-10-31", valid_upto="2026-10-31", supplier_id=buying.supplier["id"]), [buying.line()]))
    draft = buying.act(quote, "convert", target="purchase-order")
    response = buying.request("POST", f'/record/{draft["id"]}/action', {"action": "submit", "version": draft["version"]})
    assert response.status_code == 422
    assert "expired" in response.json()["detail"]
    assert buying.fresh(draft)["docstatus"] == 0


@pytest.mark.validation
def test_document_date_cannot_precede_the_order(buying):
    order = buying.order()
    draft = buying.act(order, "convert", target="purchase-receipt")
    payload = buying.payload(draft)
    payload["data"]["date"] = "2026-11-05"
    response = buying.request("PUT", f'/record/{draft["id"]}', payload)
    assert response.status_code == 422
    assert "precede" in response.json()["detail"]


@pytest.mark.workflow
def test_rate_policy_can_allow_receipt_variation(buying):
    buying.settings(same_rate=False)
    draft = buying.act(buying.order(), "convert", target="purchase-receipt")
    items = buying.payload(draft)["items"]
    items[0]["rate"] = "120"
    receipt = buying.act(buying.save(draft, items=items))
    assert receipt["grand_total"] == "1263.60"


@pytest.mark.validation
@pytest.mark.parametrize("same_rate", [True, False], ids=["rate-check-enabled", "rate-check-disabled"])
def test_returns_always_reverse_the_original_rate(buying, same_rate):
    buying.settings(same_rate=same_rate)
    receipt = buying.receipt(buying.order())
    returned = buying.act(receipt, "convert", target="purchase-return")
    payload = buying.payload(returned)
    payload["data"]["remarks"] = "Rejected goods"
    payload["items"][0]["rate"] = "120"
    response = buying.request("PUT", f'/record/{returned["id"]}', payload)
    assert response.status_code == 422


@pytest.mark.workflow
def test_cancelled_supplier_invoice_number_can_be_reused_for_its_amendment(buying):
    receipt = buying.receipt(buying.order())
    invoice = buying.invoice(receipt, bill="SUPPLIER-ORIGINAL-1")
    cancelled = buying.act(invoice, "cancel", reason="Supplier corrected the invoice")
    amendment = buying.act(cancelled, "amend")
    approved = buying.act(amendment)
    assert approved["amended_from"] == invoice["id"]
    assert approved["data"]["bill_no"] == "SUPPLIER-ORIGINAL-1"
    payables = buying.request("GET", "/report/supplier-payables").json()
    assert payables["totals"] == {"PKR": "1053.00"}


@pytest.mark.accounting
@pytest.mark.reports
def test_reports_keep_currencies_separate_and_filter_by_currency(buying):
    service = buying.create("item", dict(item_code="TEST-SERVICE", group_id=buying.group["id"], uom="Hour", is_stock_item=False))
    for currency in ["PKR", "USD"]:
        order = buying.order(items=[buying.line(item_id=service["id"], warehouse_id=None)], data={"currency": currency})
        buying.invoice(order, bill="BILL-" + currency)
    summary = buying.request("GET", "/summary").json()
    assert summary["spend"] == {"PKR": "1053.00", "USD": "1053.00"}
    report = buying.request("GET", "/report/purchase-analytics", currency="USD").json()
    assert report["totals"] == {"USD": "1053.00"}
    assert {r["currency"] for r in report["rows"]} == {"USD"}


@pytest.mark.reports
def test_csv_export_contains_all_filtered_records_not_only_the_current_page(buying):
    for i in range(23):
        buying.create("supplier", {"supplier_type": "Company"}, title=f"Export Target {i:02d}")
    page = buying.request("GET", "/records/supplier", q="Export Target", page_size=5).json()
    assert page["total"] == 23
    assert len(page["rows"]) == 5
    response = buying.request("GET", "/records/supplier", q="Export Target", page_size=5, export=True)
    assert response.status_code == 200
    rows = list(csv.DictReader(io.StringIO(response.text.lstrip("\ufeff"))))
    assert len(rows) == 23
    assert all(r["title"].startswith("Export Target") for r in rows)


@pytest.mark.security
def test_cross_company_source_line_is_rejected_even_with_local_items(buying):
    source = buying.order()
    original = buying.company
    buying.company = "Other Company"
    local_group = buying.create("item-group")
    local_item = buying.create("item", dict(item_code="LOCAL", group_id=local_group["id"], uom="Kg", is_stock_item=True))
    local_supplier = buying.create("supplier", {"supplier_type": "Company"})
    local_warehouse = buying.create("warehouse")
    response = buying.request("POST", "/records/purchase-receipt", dict(title="Cross-company source", data=buying.common(
        supplier_id=local_supplier["id"]), items=[buying.line(item_id=local_item["id"], warehouse_id=local_warehouse["id"], source_line_id=source["items"][0]["id"])]))
    assert response.status_code == 404
    assert buying.request("GET", "/records/purchase-receipt").json()["total"] == 0
    buying.company = original
    assert buying.fresh(source)["status"] == "To Receive and Bill"


@pytest.mark.accounting
def test_invoice_number_can_repeat_in_a_new_july_to_june_financial_year(buying):
    service = buying.create("item", dict(item_code="FISCAL-SERVICE", group_id=buying.group["id"], uom="Hour", is_stock_item=False))
    order = buying.order(items=[buying.line(item_id=service["id"], warehouse_id=None, qty="20")], data={"date": "2026-06-01"})
    for bill_date in ["2026-06-30", "2026-07-01"]:
        draft = buying.act(order, "convert", target="purchase-invoice")
        items = buying.payload(draft)["items"]
        items[0]["qty"] = "10"
        saved = buying.save(draft, items=items, data={"bill_no": "FY-BOUNDARY-1", "bill_date": bill_date})
        buying.act(saved)
    assert buying.request("GET", "/records/purchase-invoice").json()["total"] == 2
    assert buying.request("GET", "/report/supplier-payables").json()["totals"] == {"PKR": "2106.00"}


@pytest.mark.workflow
def test_actual_backend_app_registers_buying_routes(buying, db_engine):
    # Load the real app wiring while suppressing only its import-time migration.
    # The fixture already created the schema in a disposable database, and the
    # live-engine connection guard remains active throughout this test.
    source = Path(__file__).resolve().parents[2] / "app" / "main.py"
    spec = importlib.util.spec_from_file_location("buying_app_wiring_check", source.resolve())
    module = importlib.util.module_from_spec(spec)
    with patch("app.migrations.migrate_and_seed"):
        spec.loader.exec_module(module)

    def database():
        with Session(db_engine, autoflush=False) as db:
            yield db

    module.app.dependency_overrides[get_db] = database
    try:
        with TestClient(module.app) as http:
            response = http.get("/api/buying/catalog", headers={"Authorization": "Bearer " + buying.token})
            assert response.status_code == 200
            assert "purchase-order" in response.json()["kinds"]
            result = http.get("/api/buying/summary", params={"company": buying.company},
                headers={"Authorization": "Bearer " + buying.token})
            assert result.status_code == 200
            assert result.json()["counts"]["supplier"] == 1
    finally:
        module.app.dependency_overrides.clear()

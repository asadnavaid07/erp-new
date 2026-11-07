"""Pytest fixtures for Buying: real HTTP/auth, disposable SQLite and private files.

Do not import app.main: it runs migrations against the configured application DB.
"""
from datetime import date
from itertools import count

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from app.api.auth import router as auth_router
from app.buying import service, storage
from app.buying.api import router as buying_router
from app.buying.catalog import CATALOG
from app.database import Base, get_db
from app.models.security import Role, User
from app.security import hash_password


class FixedDate(date):
    @classmethod
    def today(cls):
        return cls(2026, 11, 6)


@pytest.fixture(autouse=True)
def isolated_runtime(monkeypatch, tmp_path):
    """Fail immediately if a new test accidentally uses the live DB engine."""
    from app import database

    def deny_live_connection(*args, **kwargs):
        pytest.fail("Buying tests must never connect to the application database")

    monkeypatch.setattr(database.engine, "connect", deny_live_connection)
    monkeypatch.setattr(storage, "STORAGE_ROOT", tmp_path / "private-buying-files")
    monkeypatch.setattr(service, "date", FixedDate)


@pytest.fixture(scope="session")
def test_credentials():
    password = "isolated-pytest-password"
    return password, hash_password(password)


@pytest.fixture
def db_engine(tmp_path, test_credentials):
    engine = create_engine(
        f"sqlite:///{(tmp_path / 'buying-pytest.db').as_posix()}",
        connect_args={"check_same_thread": False, "timeout": 15},
    )

    @event.listens_for(engine, "connect")
    def foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    role_names = {
        "cfo": "CFO", "manager": "Purchase Manager", "buyer": "Purchase User",
        "system": "System Manager", "employee": "EMPLOYEE", "unprivileged": None,
    }
    with Session(engine) as db:
        for username, role_name in role_names.items():
            db.add(User(
                username=username, email=f"{username}@pytest.invalid",
                password_hash=test_credentials[1], is_active=True,
                roles=[Role(name=role_name)] if role_name else [],
            ))
        db.commit()
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture
def client(db_engine):
    app = FastAPI()
    app.include_router(auth_router)
    app.include_router(buying_router)

    def database():
        with Session(db_engine, autoflush=False) as db:
            yield db

    app.dependency_overrides[get_db] = database
    with TestClient(app) as http:
        yield http
    app.dependency_overrides.clear()


class BuyingAPI:
    """HTTP test client. Expected business outcomes belong in the test functions."""
    def __init__(self, client, token, company="Pytest Company", ids=None):
        self.client, self.token, self.company = client, token, company
        self.ids = ids if ids is not None else count(1)
        self.today = FixedDate.today().isoformat()

    def request(self, method, path, body=None, *, authenticate=True, **params):
        return self.client.request(
            method, "/api/buying" + path,
            params={"company": self.company, **params}, json=body,
            headers={"Authorization": "Bearer " + self.token} if authenticate else {},
        )

    def create(self, kind, data=None, items=None, title=None):
        response = self.request("POST", "/records/" + kind, {
            "title": title or f"Pytest {kind} {next(self.ids)}",
            "data": data or {}, "items": items or [],
        })
        assert response.status_code == 201, response.text
        return response.json()

    def detail(self, row):
        response = self.request("GET", f'/record/{row["id"]}')
        assert response.status_code == 200, response.text
        return response.json()

    def fresh(self, row):
        return self.detail(row)["record"]

    def payload(self, row):
        allowed = {f["key"] for f in CATALOG[row["kind"]]["fields"]}
        data = {k: v for k, v in row["data"].items() if k in allowed}
        if "scores" in row["data"]:
            data["scores"] = [{k: s[k] for k in ("criterion_id", "score")} for s in row["data"]["scores"]]
        line_keys = ("item_id", "warehouse_id", "source_line_id", "qty", "rate", "discount", "tax", "description")
        return dict(title=row["title"], data=data, version=row["version"],
                    items=[{k: l[k] for k in line_keys} for l in row["items"]])

    def save(self, row, *, data=None, items=None, title=None):
        payload = self.payload(row)
        payload["data"].update(data or {})
        if items is not None:
            payload["items"] = items
        if title is not None:
            payload["title"] = title
        response = self.request("PUT", f'/record/{row["id"]}', payload)
        assert response.status_code == 200, response.text
        return response.json()

    def act(self, row, action="submit", **options):
        response = self.request("POST", f'/record/{row["id"]}/action', {
            "action": action, "version": row["version"], **options,
        })
        assert response.status_code == 200, response.text
        return response.json()

    def common(self, **changes):
        return {"date": self.today, "required_by": self.today, "currency": "PKR", **changes}

    def line(self, **changes):
        return {"item_id": self.item["id"], "warehouse_id": self.warehouse["id"],
                "qty": "10", "rate": "100", "discount": "10", "tax": "17", **changes}

    def order(self, *, items=None, data=None):
        return self.act(self.create("purchase-order", data=self.common(
            supplier_id=self.supplier["id"], **(data or {})), items=items or [self.line()]))

    def receipt(self, order):
        return self.act(self.act(order, "convert", target="purchase-receipt"))

    def invoice(self, source, bill=None):
        draft = self.act(source, "convert", target="purchase-invoice")
        return self.act(self.save(draft, data={"bill_no": bill or f"PYTEST-BILL-{next(self.ids)}"}))

    def settings(self, **changes):
        response = self.request("GET", "/records/settings")
        assert response.status_code == 200, response.text
        values = dict(po_required=True, pr_required=True, same_rate=True, default_currency="PKR")
        values.update(changes)
        existing = response.json()["rows"]
        return self.save(existing[0], data=values) if existing else self.create("settings", values)

    def masters(self):
        self.group = self.create("item-group", title="Pytest Materials")
        self.item = self.create("item", dict(
            item_code="PYTEST-STEEL", group_id=self.group["id"], uom="Kg",
            is_stock_item=True, purchase_enabled=True, default_rate="100", reorder_level="20",
        ), title="Pytest Steel")
        self.warehouse = self.create("warehouse", title="Pytest Stores")
        self.supplier = self.create("supplier", {"supplier_type": "Company"}, title="Pytest Supplier")
        return self


@pytest.fixture
def as_user(client, test_credentials):
    ids = count(1)

    def login(username):
        response = client.post("/api/auth/login", json={
            "username_or_email": username, "password": test_credentials[0],
        })
        assert response.status_code == 200, response.text
        return BuyingAPI(client, response.json()["access_token"], ids=ids)

    return login


@pytest.fixture
def buying(as_user):
    return as_user("cfo").masters()

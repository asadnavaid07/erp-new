"""Additive SQLite migrations and idempotent reference-data initialization."""

import logging

from sqlalchemy import MetaData, inspect, text
from sqlalchemy.schema import CreateIndex, CreateTable
from sqlalchemy.orm import Session

from app.database import Base, engine
from app.models import cash_management as _cash_management  # register model metadata
from app.models import manufacturing as _manufacturing  # register manufacturing metadata
from app.models import payments as _payments  # register payments and accounting metadata
from app.models.asset import Asset as _asset  # register existing metadata
from app.models.invoice import Invoice as _invoice  # register invoice metadata
from app.models.account import (
    Account as _account,
    JournalEntry as _journal_entry,
    JournalEntryItem as _journal_entry_item,
)  # register accounts metadata
from app.buying import models as _buying  # register additive Buying tables
from app.models import quality as _quality  # register Quality management tables
from app.models import hr as _hr  # register HR tax declaration storage
from app.models.security import Role, User as _user  # register identity metadata
from app.models.cash_management import (
    CashAccount,
    CashLedgerAccount,
    ExpenseCategory,
)
from app.api.accounts import seed_accounts_data_if_empty
from app.api.quality import seed_quality_demo_if_empty


MIGRATION_ID = "0001_cash_management"
IDENTITY_MIGRATION_ID = "0002_identity_and_cash_user_foreign_keys"
CASH_RECONCILIATION_REQUESTS_MIGRATION_ID = "0003_cash_reconciliation_requests"
ADDITIONAL_CASH_REQUESTS_MIGRATION_ID = "0004_additional_cash_requests"
BUYING_MIGRATION_ID = "0005_buying"
MANUFACTURING_MIGRATION_ID = "0006_manufacturing"
PAYMENTS_MIGRATION_ID = "0007_payments_accounting"
QUALITY_MIGRATION_ID = "0008_quality_management"

CATEGORIES = (
    "Office Supplies",
    "Transportation",
    "Fuel",
    "Food and Refreshments",
    "Equipment",
    "Maintenance",
    "Utilities",
    "Miscellaneous",
)
ROLE_SEEDS = (
    ("CEO", "Chief Executive Officer with full unrestricted access"),
    ("ADMIN", "System Administrator with full access and configuration"),
    ("CFO", "Cash management executive access"),
    ("EMPLOYEE", "Employee cash management access"),
    ("FINANCE_HEAD", "Head of Finance & Accounts department"),
    ("FINANCE_EMPLOYEE", "Finance & Accounts department employee"),
    ("SALES_HEAD", "Head of Sales & Commercial department"),
    ("SALES_EMPLOYEE", "Sales representative / executive"),
    ("BUYING_HEAD", "Head of Procurement / Purchasing department"),
    ("BUYING_EMPLOYEE", "Procurement officer / buyer"),
    ("STOCK_HEAD", "Head of Warehouse & Inventory department"),
    ("STOCK_EMPLOYEE", "Warehouse clerk / storekeeper"),
    ("MANUFACTURING_HEAD", "Head of Production & Manufacturing department"),
    ("MANUFACTURING_EMPLOYEE", "Production line supervisor / operator"),
    ("SUPPORT_HEAD", "Head of Customer Support department"),
    ("SUPPORT_EMPLOYEE", "Customer support agent"),
)

USER_FOREIGN_KEYS = {
    "cash_accounts": {"owner_user_id": ("users", "id", "RESTRICT")},
    "cash_allocations": {"employee_id": ("users", "id", "RESTRICT"), "created_by": ("users", "id", "RESTRICT")},
    "expenses": {"employee_id": ("users", "id", "RESTRICT")},
    "expense_attachments": {"uploaded_by": ("users", "id", "RESTRICT")},
    "cash_transactions": {"created_by": ("users", "id", "RESTRICT")},
    "expense_reviews": {"reviewed_by": ("users", "id", "RESTRICT")},
    "cash_reconciliations": {
        "employee_id": ("users", "id", "RESTRICT"),
        "requested_by": ("users", "id", "RESTRICT"),
        "reviewed_by": ("users", "id", "RESTRICT"),
    },
    "cash_adjustments": {"approved_by": ("users", "id", "RESTRICT")},
    "audit_logs": {"user_id": ("users", "id", "SET NULL")},
}


def _upgrade_cash_user_foreign_keys() -> None:
    """Rebuild affected SQLite tables, copying all rows and adding identity FKs.

    If an older database contains IDs with no matching user, preserve those rows
    and leave that table's constraints unchanged. No placeholder users are made.
    """
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    quote = engine.dialect.identifier_preparer.quote
    for table_name, columns in USER_FOREIGN_KEYS.items():
        if table_name not in existing_tables:
            continue
        table = Base.metadata.tables[table_name]
        current_fks = inspector.get_foreign_keys(table_name)
        if all(
            any(fk.get("constrained_columns") == [column] and fk.get("referred_table") == target[0]
                and fk.get("referred_columns") == [target[1]] for fk in current_fks)
            for column, target in columns.items()
        ):
            continue

        actual_columns = {column["name"] for column in inspector.get_columns(table_name)}
        orphaned = []
        with engine.connect() as connection:
            for column in columns:
                if column not in actual_columns:
                    continue
                values = connection.execute(text(
                    f"SELECT DISTINCT {quote(column)} FROM {quote(table_name)} "
                    f"WHERE {quote(column)} IS NOT NULL AND {quote(column)} NOT IN (SELECT id FROM users) LIMIT 5"
                )).scalars().all()
                if values:
                    orphaned.extend((column, value) for value in values)
        if orphaned:
            logging.warning("Preserving %s rows in %s with unresolved user references; no placeholder users were created", len(orphaned), table_name)
            continue

        temp_name = f"__identity_upgrade_{table_name}"
        temp_metadata = MetaData()
        for metadata_table in Base.metadata.sorted_tables:
            metadata_table.to_metadata(temp_metadata)
        temp_table = temp_metadata.tables[table_name]
        temp_table.name = temp_name
        with engine.connect() as connection:
            connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
            connection.commit()
            try:
                connection.exec_driver_sql("BEGIN IMMEDIATE")
                connection.exec_driver_sql(str(CreateTable(temp_table).compile(dialect=engine.dialect)))
                names = [column.name for column in table.columns if column.name in actual_columns]
                quoted_names = ", ".join(quote(name) for name in names)
                connection.exec_driver_sql(
                    f"INSERT INTO {quote(temp_name)} ({quoted_names}) SELECT {quoted_names} FROM {quote(table_name)}"
                )
                connection.exec_driver_sql(f"DROP TABLE {quote(table_name)}")
                connection.exec_driver_sql(f"ALTER TABLE {quote(temp_name)} RENAME TO {quote(table_name)}")
                for index in table.indexes:
                    connection.exec_driver_sql(str(CreateIndex(index, if_not_exists=True).compile(dialect=engine.dialect)))
                connection.commit()
            except Exception:
                connection.rollback()
                raise
            finally:
                connection.exec_driver_sql("PRAGMA foreign_keys=ON")
                connection.commit()


def migrate_and_seed() -> None:
    """Create missing tables and safe baseline records; never set an opening balance."""
    Base.metadata.create_all(bind=engine)
    _upgrade_cash_user_foreign_keys()
    with engine.begin() as connection:
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_expense_attachment_expense_hash ON expense_attachments (expense_id, file_hash)"))
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE IF NOT EXISTS schema_migrations (version VARCHAR(100) PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)"))
        connection.execute(
            text("INSERT OR IGNORE INTO schema_migrations (version) VALUES (:version)"),
            {"version": MIGRATION_ID},
        )
        connection.execute(
            text("INSERT OR IGNORE INTO schema_migrations (version) VALUES (:version)"),
            {"version": IDENTITY_MIGRATION_ID},
        )
        connection.execute(
            text("INSERT OR IGNORE INTO schema_migrations (version) VALUES (:version)"),
            {"version": CASH_RECONCILIATION_REQUESTS_MIGRATION_ID},
        )
        connection.execute(
            text("INSERT OR IGNORE INTO schema_migrations (version) VALUES (:version)"),
            {"version": ADDITIONAL_CASH_REQUESTS_MIGRATION_ID},
        )
        connection.execute(
            text("INSERT OR IGNORE INTO schema_migrations (version) VALUES (:version)"),
            {"version": BUYING_MIGRATION_ID},
        )
        connection.execute(
            text("INSERT OR IGNORE INTO schema_migrations (version) VALUES (:version)"),
            {"version": MANUFACTURING_MIGRATION_ID},
        )
        connection.execute(
            text("INSERT OR IGNORE INTO schema_migrations (version) VALUES (:version)"),
            {"version": PAYMENTS_MIGRATION_ID},
        )
        connection.execute(
            text("INSERT OR IGNORE INTO schema_migrations (version) VALUES (:version)"),
            {"version": QUALITY_MIGRATION_ID},
        )

    with Session(engine) as db, db.begin():
        for role_name, description in ROLE_SEEDS:
            if db.query(Role).filter(Role.name == role_name).one_or_none() is None:
                db.add(Role(name=role_name, description=description))

        company = db.query(CashAccount).filter(CashAccount.account_type == "COMPANY").one_or_none()
        if company is None:
            company = CashAccount(account_name="Company Cash", account_type="COMPANY", currency="PKR", status="ACTIVE")
            db.add(company)
            db.flush()
        if company.ledger_account is None:
            db.add(CashLedgerAccount(account_name=company.account_name, account_kind="CASH", cash_account=company))

        categories = {}
        for name in CATEGORIES:
            category = db.query(ExpenseCategory).filter(ExpenseCategory.category_name == name).one_or_none()
            if category is None:
                category = ExpenseCategory(category_name=name, is_active=True)
                db.add(category)
                db.flush()
            categories[name] = category
            if category.ledger_account is None:
                db.add(CashLedgerAccount(account_name=name, account_kind="EXPENSE", expense_category=category))

        seed_accounts_data_if_empty(db)
        seed_quality_demo_if_empty(db)
        try:
            from seed_demo_accounts import seed as seed_demo_accounts
            seed_demo_accounts()
        except Exception as seed_err:
            logging.warning("seed_demo_accounts error: %s", seed_err)


def schema_status() -> dict:
    inspector = inspect(engine)
    with engine.connect() as connection:
        versions = connection.execute(text("SELECT version FROM schema_migrations ORDER BY version")).scalars().all()
    return {"tables": inspector.get_table_names(), "migrations": versions}

"""Interactive account provisioning; credentials are prompted, never command arguments."""

import argparse
import getpass
import os
import secrets
import sys
from pathlib import Path
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy.exc import IntegrityError
from sqlalchemy.engine import make_url

from app.database import DATABASE_URL, SessionLocal
from app.migrations import migrate_and_seed
from app.models.cash_management import (
    AdditionalCashRequest,
    AuditLog,
    CashAccount,
    CashAllocation,
    CashLedgerAccount,
)
from app.models.security import AuthSession, Role, User
from app.security import hash_password
from app.services import cash_management as cash
from app.services.identity import provision_first_cfo, reset_cfo_password as reset_cfo


def _read_password() -> str:
    if not sys.stdin.isatty():
        raise RuntimeError("Password entry requires an interactive terminal; refusing visible password input")
    first = getpass.getpass("New password (12+ characters): ")
    second = getpass.getpass("Confirm password: ")
    if first != second:
        raise ValueError("Passwords did not match")
    return first


def provision_cfo() -> None:
    migrate_and_seed()
    username = input("CFO username: ").strip()
    email = input("CFO email: ").strip().casefold()
    password = _read_password()
    with SessionLocal() as db:
        try:
            with db.begin():
                provision_first_cfo(db, username=username, email=email, password=password)
        except IntegrityError:
            raise ValueError("A matching username, email, or CFO account already exists")
    print(f"CFO account provisioned for {username}. No password was displayed or logged.")


def reset_cfo_password(username: str) -> None:
    migrate_and_seed()
    new_password = _read_password()
    with SessionLocal() as db:
        with db.begin():
            reset_cfo(db, username=username, password=new_password)
    print(f"Password reset for CFO account {username}; active sessions were revoked.")


DEMO_EMPLOYEES = (
    ("demo-employee01", "demo-employee01@demo.invalid", "Demo Employee One", "30000.00"),
    ("demo-employee02", "demo-employee02@demo.invalid", "Demo Employee Two", "25000.00"),
    ("demo-employee03", "demo-employee03@demo.invalid", "Demo Employee Three", "20000.00"),
)


def _require_local_development_database() -> None:
    if os.getenv("ARG_ERP_ENV", "").casefold() != "development" or os.getenv("ARG_ERP_ALLOW_DEMO_SEED") != "YES":
        raise RuntimeError("Demo data is disabled. Set ARG_ERP_ENV=development and ARG_ERP_ALLOW_DEMO_SEED=YES explicitly.")
    url = make_url(DATABASE_URL)
    backend_root = Path(__file__).resolve().parents[1]
    if url.get_backend_name() != "sqlite" or not url.database:
        raise RuntimeError("Demo data can only be seeded into the local SQLite development database")
    database_path = Path(url.database).resolve()
    if database_path.parent != backend_root or database_path.name != "arg_erp.db":
        raise RuntimeError("Demo seeding is restricted to this project's local erp-backend/arg_erp.db")


def seed_cash_demo() -> None:
    """Explicitly seed identifiable local-only users and posted ledger allocations."""
    _require_local_development_database()
    migrate_and_seed()
    generated: list[tuple[str, str, str]] = []
    user_ids: list[tuple[str, int, str, str]] = []
    with SessionLocal() as db:
        role = db.query(Role).filter(Role.name == "EMPLOYEE").one()
        company = db.query(CashAccount).filter(CashAccount.account_type == "COMPANY").one()
        # Validate all collisions before opening-balance or employee writes.
        for username, email, display_name, amount in DEMO_EMPLOYEES:
            by_name = db.query(User).filter(User.username == username).one_or_none()
            by_email = db.query(User).filter(User.email == email).one_or_none()
            existing = by_name or by_email
            if existing and (existing.username != username or existing.email != email
                             or not any(user_role.name == "EMPLOYEE" for user_role in existing.roles)):
                raise RuntimeError(f"Refusing to reuse non-demo account matching {username} or {email}")

        company_balance = cash.account_balance(db, company.id)
        remaining_demo_allocations = Decimal("0.00")
        for username, _email, _display_name, amount in DEMO_EMPLOYEES:
            existing = db.query(CashAllocation).filter(
                CashAllocation.allocation_reference == f"DEMO-SEED-{username.upper()}-INITIAL"
            ).one_or_none()
            if existing is None or existing.status != "POSTED":
                remaining_demo_allocations += Decimal(amount)
        if company_balance == 0:
            cash.initialize_company_cash(
                db, amount="100000.00", actor_id=None,
                idempotency_key="DEMO-SEED-OPENING-CASH-V1",
                transaction_reference="DEMO-SEED-OPENING-CASH-V1",
                description="DEVELOPMENT DEMO ONLY: seeded company cash; not a real opening balance",
            )
            company_balance = cash.account_balance(db, company.id)
        if company_balance < remaining_demo_allocations:
            raise RuntimeError(
                f"Insufficient company cash for remaining demo allocations: need PKR {remaining_demo_allocations}; "
                f"available PKR {company_balance}. No demo employee records were created by this run."
            )

        db.rollback()
        with db.begin():
            role = db.query(Role).filter(Role.name == "EMPLOYEE").one()
            for username, email, display_name, amount in DEMO_EMPLOYEES:
                user = db.query(User).filter(User.username == username).one_or_none()
                if user is None:
                    temporary_password = secrets.token_urlsafe(24)
                    user = User(username=username, email=email, password_hash=hash_password(temporary_password),
                                is_active=True, roles=[role])
                    db.add(user)
                    db.flush()
                    generated.append((username, temporary_password, display_name))
                account = db.query(CashAccount).filter(
                    CashAccount.account_type == "EMPLOYEE", CashAccount.owner_user_id == user.id
                ).one_or_none()
                if account is None:
                    account = CashAccount(account_name=display_name, account_type="EMPLOYEE",
                                          owner_user_id=user.id, currency="PKR", status="ACTIVE")
                    db.add(account)
                    db.flush()
                if account.ledger_account is None:
                    db.add(CashLedgerAccount(account_name=display_name, account_kind="CASH", cash_account=account))
                user_ids.append((username, user.id, display_name, amount))

        company = db.query(CashAccount).filter(CashAccount.account_type == "COMPANY").one()
        for username, user_id, display_name, amount in user_ids:
            account = db.query(CashAccount).filter(
                CashAccount.account_type == "EMPLOYEE", CashAccount.owner_user_id == user_id
            ).one()
            reference = f"DEMO-SEED-{username.upper()}-INITIAL"
            allocation = cash.create_allocation(
                db, allocation_reference=reference, employee_id=user_id,
                source_account_id=company.id, destination_account_id=account.id,
                amount=amount, allocation_type="INITIAL", allocation_date=date.today(),
                created_by=None,
                description=f"DEVELOPMENT DEMO ONLY: posted test allocation for {display_name}",
            )
            if allocation.status == "INITIATED":
                cash.acknowledge_allocation(db, allocation_id=allocation.id, actor_id=None)
            if allocation.status != "POSTED":
                cash.post_allocation(db, allocation_id=allocation.id,
                                     idempotency_key=f"DEMO-SEED-POST-{username.upper()}")

    print("Development demo employees are provisioned; demo money is clearly labeled in the ledger.")
    if generated:
        print("Temporary credentials (shown once; store them securely):")
        for username, password, display_name in generated:
            print(f"{display_name} | username: {username} | temporary password: {password}")
    else:
        print("All demo employees already existed; credentials were not changed or reprinted.")


def deactivate_cash_demo() -> None:
    """Disable demo logins only after their ledger cash is physically returned."""
    _require_local_development_database()
    migrate_and_seed()
    with SessionLocal() as db, db.begin():
        for username, email, _display_name, _amount in DEMO_EMPLOYEES:
            user = db.query(User).filter(User.username == username, User.email == email).one_or_none()
            if user is None:
                continue
            account = db.query(CashAccount).filter(
                CashAccount.account_type == "EMPLOYEE", CashAccount.owner_user_id == user.id
            ).one_or_none()
            if account and cash.account_balance(db, account.id) != 0:
                raise RuntimeError(f"{username} still holds ledger cash; physically return it and record the return before deactivation")
            pending = db.query(AdditionalCashRequest).filter(
                AdditionalCashRequest.employee_id == user.id,
                AdditionalCashRequest.status.in_(["PENDING", "APPROVED"]),
            ).count()
            if pending:
                raise RuntimeError(f"{username} has pending or approved cash requests; resolve them before deactivation")
        for username, email, _display_name, _amount in DEMO_EMPLOYEES:
            user = db.query(User).filter(User.username == username, User.email == email).one_or_none()
            if user is None:
                continue
            user.is_active = False
            for auth_session in db.query(AuthSession).filter(AuthSession.user_id == user.id,
                                                              AuthSession.revoked_at.is_(None)):
                auth_session.revoked_at = datetime.utcnow()
            account = db.query(CashAccount).filter(
                CashAccount.account_type == "EMPLOYEE", CashAccount.owner_user_id == user.id
            ).one_or_none()
            if account:
                account.status = "INACTIVE"
            db.add(AuditLog(user_id=None, action="DEACTIVATE_DEMO_USER", entity_type="User",
                            entity_id=str(user.id), new_values={"username": username, "is_active": False}))
    print("Demo employee logins disabled. Posted allocations, expenses, requests, and ledger records were preserved.")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("provision-cfo", help="Create the first CFO account interactively")
    reset = commands.add_parser("reset-cfo-password", help="Reset a CFO password interactively")
    reset.add_argument("username")
    commands.add_parser("seed-cash-demo", help="Seed local demo employees and test cash allocations")
    commands.add_parser("deactivate-cash-demo", help="Disable demo logins without deleting financial history")
    args = parser.parse_args()
    if args.command == "provision-cfo":
        provision_cfo()
    elif args.command == "reset-cfo-password":
        reset_cfo_password(args.username)
    elif args.command == "seed-cash-demo":
        seed_cash_demo()
    else:
        deactivate_cash_demo()


if __name__ == "__main__":
    main()

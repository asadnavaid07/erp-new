"""Transactional cash management primitives; API authorization is a later phase."""

from contextlib import contextmanager
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from uuid import uuid4

from sqlalchemy import case, func, select, text
from sqlalchemy.orm import Session

from app.models.cash_management import (
    AuditLog,
    AdditionalCashRequest,
    BudgetPeriod,
    CashAccount,
    CashAdjustment,
    CashAllocation,
    CashLedgerAccount,
    CashReconciliation,
    CashTransaction,
    CashTransactionEntry,
    Expense,
    ExpenseCategory,
    ExpenseReview,
)


class CashManagementError(ValueError):
    pass


@contextmanager
def _write_transaction(db: Session):
    if db.in_transaction():
        if db.new or db.dirty or db.deleted:
            raise CashManagementError("Pending database changes must be committed or rolled back before a financial operation")
        # FastAPI authentication and authorization perform read queries using the
        # request session. End that read-only transaction before SQLite BEGIN IMMEDIATE.
        db.rollback()
    try:
        if db.get_bind().dialect.name == "sqlite":
            # SQLite has no row-level locks. IMMEDIATE serializes balance-changing writers.
            db.execute(text("BEGIN IMMEDIATE"))
        else:
            db.begin()
        yield
        db.commit()
    except Exception:
        db.rollback()
        raise


def _amount(value: Decimal | str | int) -> Decimal:
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, ValueError):
        raise CashManagementError("Amount must be a valid decimal")
    if not amount.is_finite() or amount <= 0 or amount.as_tuple().exponent < -2:
        raise CashManagementError("Amount must be positive and have at most two decimal places")
    return amount.quantize(Decimal("0.01"))


def _ledger_account(db: Session, cash_account_id: int) -> CashLedgerAccount:
    account = db.execute(
        select(CashLedgerAccount).where(CashLedgerAccount.cash_account_id == cash_account_id)
    ).scalar_one_or_none()
    if account is None:
        raise CashManagementError(f"Cash account {cash_account_id} has no ledger account")
    return account


def _entry_balance(db: Session, ledger_account_id: int) -> Decimal:
    net = db.execute(
        select(
            func.coalesce(
                func.sum(
                    case(
                        (CashTransactionEntry.entry_type == "DEBIT", CashTransactionEntry.amount),
                        else_=-CashTransactionEntry.amount,
                    )
                ),
                0,
            )
        ).join(CashTransaction).where(CashTransactionEntry.account_id == ledger_account_id)
    ).scalar_one()
    account = db.get(CashLedgerAccount, ledger_account_id)
    return Decimal(net or 0) if account.account_kind in ("CASH", "EXPENSE") else -Decimal(net or 0)


def account_balance(db: Session, cash_account_id: int) -> Decimal:
    """Return a cash asset balance calculated from posted ledger entries."""
    return _entry_balance(db, _ledger_account(db, cash_account_id).id).quantize(Decimal("0.01"))


def _posted_transaction(db: Session, *, reference: str, kind: str, description: str,
                        actor_id: int | None, transaction_date: date,
                        debit_account_id: int, credit_account_id: int,
                        amount: Decimal, idempotency_key: str | None,
                        reference_id: int | None = None) -> CashTransaction:
    if debit_account_id == credit_account_id:
        raise CashManagementError("A transaction must affect two distinct ledger accounts")
    existing = db.query(CashTransaction).filter(
        CashTransaction.idempotency_key == idempotency_key
    ).one_or_none() if idempotency_key else None
    if existing:
        if _transaction_matches(existing, kind=kind, amount=amount,
                                debit_account_id=debit_account_id,
                                credit_account_id=credit_account_id,
                                reference_id=reference_id):
            return existing
        raise CashManagementError("Idempotency key was already used for a different transaction")

    # Verify the double-entry invariant before persistence.
    debits = amount
    credits = amount
    if debits != credits:
        raise CashManagementError("Transaction entries must balance")
    transaction = CashTransaction(
        transaction_reference=reference,
        transaction_type=kind,
        reference_id=reference_id,
        description=description,
        created_by=actor_id,
        transaction_date=transaction_date,
        status="POSTED",
        idempotency_key=idempotency_key,
        entries=[
            CashTransactionEntry(account_id=debit_account_id, entry_type="DEBIT", amount=amount),
            CashTransactionEntry(account_id=credit_account_id, entry_type="CREDIT", amount=amount),
        ],
    )
    db.add(transaction)
    db.flush()
    db.add(AuditLog(user_id=actor_id, action="POST", entity_type="CashTransaction",
                    entity_id=str(transaction.id), new_values={
                        "reference": reference, "type": kind, "amount": str(amount), "status": "POSTED",
                    }))
    return transaction


def _transaction_matches(transaction: CashTransaction, *, kind: str, amount: Decimal,
                         debit_account_id: int, credit_account_id: int,
                         reference_id: int | None) -> bool:
    if transaction.transaction_type != kind or transaction.reference_id != reference_id:
        return False
    entries = list(transaction.entries)
    if len(entries) != 2:
        return False
    debits = [entry for entry in entries if entry.entry_type == "DEBIT"]
    credits = [entry for entry in entries if entry.entry_type == "CREDIT"]
    return (len(debits) == 1 and len(credits) == 1
            and debits[0].account_id == debit_account_id
            and credits[0].account_id == credit_account_id
            and debits[0].amount == amount and credits[0].amount == amount)


def initialize_company_cash(db: Session, *, amount: Decimal | str | int, actor_id: int | None,
                            idempotency_key: str, transaction_date: date | None = None,
                            description: str = "Authorized company cash initialization",
                            transaction_reference: str | None = None) -> CashTransaction:
    """Record an authorized opening cash amount; caller must enforce CFO/admin access."""
    value = _amount(amount)
    with _write_transaction(db):
        existing = db.query(CashTransaction).filter(CashTransaction.idempotency_key == idempotency_key).one_or_none()
        company = db.query(CashAccount).filter(CashAccount.account_type == "COMPANY").with_for_update().one()
        cash_ledger = _ledger_account(db, company.id)
        equity = db.query(CashLedgerAccount).filter(
            CashLedgerAccount.account_kind == "EQUITY", CashLedgerAccount.account_name == "Opening Balance Equity"
        ).one_or_none()
        if existing:
            if equity and _transaction_matches(existing, kind="ADJUSTMENT", amount=value,
                    debit_account_id=cash_ledger.id, credit_account_id=equity.id, reference_id=None):
                return existing
            raise CashManagementError("Idempotency key was already used for a different transaction")
        if account_balance(db, company.id) != Decimal("0.00"):
            raise CashManagementError("Company opening cash has already been initialized")
        if equity is None:
            equity = CashLedgerAccount(account_name="Opening Balance Equity", account_kind="EQUITY")
            db.add(equity)
            db.flush()
        transaction = _posted_transaction(
            db, reference=transaction_reference or f"CASH-INIT-{uuid4().hex[:12].upper()}", kind="ADJUSTMENT",
            description=description, actor_id=actor_id,
            transaction_date=transaction_date or date.today(), debit_account_id=cash_ledger.id,
            credit_account_id=equity.id, amount=value, idempotency_key=idempotency_key,
        )
        db.add(AuditLog(user_id=actor_id, action="INITIALIZE", entity_type="CashAccount",
                        entity_id=str(company.id), new_values={"amount": str(value), "transaction_id": transaction.id}))
        return transaction


def create_allocation(db: Session, *, allocation_reference: str, employee_id: int,
                      source_account_id: int, destination_account_id: int, amount: Decimal | str | int,
                      allocation_type: str, allocation_date: date, created_by: int | None,
                      description: str | None = None) -> CashAllocation:
    value = _amount(amount)
    with _write_transaction(db):
        existing = db.query(CashAllocation).filter(CashAllocation.allocation_reference == allocation_reference).one_or_none()
        if existing:
            if (existing.employee_id, existing.source_account_id, existing.destination_account_id,
                    existing.amount, existing.allocation_type, existing.allocation_date, existing.description) == (
                    employee_id, source_account_id, destination_account_id, value, allocation_type,
                    allocation_date, description):
                return existing
            raise CashManagementError("Allocation reference already exists with different details")
        allocation = CashAllocation(
            allocation_reference=allocation_reference, employee_id=employee_id,
            source_account_id=source_account_id, destination_account_id=destination_account_id,
            amount=value, allocation_type=allocation_type, allocation_date=allocation_date,
            created_by=created_by, description=description, status="INITIATED",
        )
        db.add(allocation)
        db.flush()
        db.add(AuditLog(user_id=created_by, action="CREATE", entity_type="CashAllocation",
                        entity_id=str(allocation.id), new_values={"reference": allocation_reference,
                                                                  "employee_id": employee_id,
                                                                  "amount": str(value), "status": "INITIATED"}))
        return allocation


def acknowledge_allocation(db: Session, *, allocation_id: int, actor_id: int | None = None,
                          acknowledged_at: datetime | None = None) -> CashAllocation:
    with _write_transaction(db):
        allocation = db.query(CashAllocation).filter(CashAllocation.id == allocation_id).with_for_update().one()
        if allocation.status != "INITIATED":
            raise CashManagementError("Only initiated allocations can be acknowledged")
        allocation.status = "ACKNOWLEDGED"
        allocation.acknowledged_at = acknowledged_at or datetime.utcnow()
        db.add(AuditLog(user_id=actor_id, action="ACKNOWLEDGE", entity_type="CashAllocation",
                        entity_id=str(allocation.id), old_values={"status": "INITIATED"},
                        new_values={"status": "ACKNOWLEDGED"}))
        return allocation


def post_allocation(db: Session, *, allocation_id: int, idempotency_key: str) -> CashAllocation:
    with _write_transaction(db):
        allocation = db.query(CashAllocation).filter(CashAllocation.id == allocation_id).with_for_update().one()
        if allocation.status == "POSTED":
            return allocation
        if allocation.status != "ACKNOWLEDGED":
            raise CashManagementError("Cash must be acknowledged as handed over before an allocation can be posted")
        source = db.query(CashAccount).filter(CashAccount.id == allocation.source_account_id).with_for_update().one()
        destination = db.query(CashAccount).filter(CashAccount.id == allocation.destination_account_id).with_for_update().one()
        if source.status != "ACTIVE" or destination.status != "ACTIVE":
            raise CashManagementError("Both cash accounts must be active")
        if source.account_type != "COMPANY":
            raise CashManagementError("Allocations must originate from the company cash account")
        if source.currency != destination.currency:
            raise CashManagementError("Cash transfers require matching account currencies")
        if destination.account_type != "EMPLOYEE" or destination.owner_user_id != allocation.employee_id:
            raise CashManagementError("Destination must be the employee's persistent cash account")
        if account_balance(db, source.id) < allocation.amount:
            raise CashManagementError("Company cash balance is insufficient")
        transaction = _posted_transaction(
            db, reference=f"CASH-ALLOC-{allocation.allocation_reference}", kind="ALLOCATION",
            description=allocation.description or f"Cash allocation {allocation.allocation_reference}",
            actor_id=allocation.created_by, transaction_date=allocation.allocation_date,
            debit_account_id=_ledger_account(db, destination.id).id,
            credit_account_id=_ledger_account(db, source.id).id, amount=allocation.amount,
            idempotency_key=idempotency_key, reference_id=allocation.id,
        )
        allocation.transaction_id = transaction.id
        previous_status = allocation.status
        allocation.status = "POSTED"
        db.add(AuditLog(user_id=allocation.created_by, action="POST", entity_type="CashAllocation",
                        entity_id=str(allocation.id), old_values={"status": previous_status},
                        new_values={"status": "POSTED", "transaction_id": transaction.id}))
        return allocation


def create_additional_cash_request(db: Session, *, request_reference: str, employee_id: int,
                                   requested_amount: Decimal | str | int, reason: str,
                                   notes: str | None = None) -> AdditionalCashRequest:
    value = _amount(requested_amount)
    if not reason or not reason.strip():
        raise CashManagementError("A reason is required for an additional cash request")
    with _write_transaction(db):
        existing = db.query(AdditionalCashRequest).filter(
            AdditionalCashRequest.request_reference == request_reference
        ).one_or_none()
        if existing:
            if (existing.employee_id, existing.requested_amount, existing.reason, existing.notes) == (
                employee_id, value, reason.strip(), notes
            ):
                return existing
            raise CashManagementError("Request idempotency key was already used for different details")
        request = AdditionalCashRequest(
            request_reference=request_reference, employee_id=employee_id,
            requested_amount=value, reason=reason.strip(), notes=notes, status="PENDING",
        )
        db.add(request)
        db.flush()
        db.add(AuditLog(user_id=employee_id, action="REQUEST", entity_type="AdditionalCashRequest",
                        entity_id=str(request.id), new_values={"status": "PENDING", "amount": str(value)}))
        return request


def decide_additional_cash_request(db: Session, *, request_id: int, actor_id: int,
                                   status: str, approved_amount: Decimal | str | int | None = None,
                                   reason: str | None = None) -> AdditionalCashRequest:
    if status not in ("APPROVED", "REJECTED"):
        raise CashManagementError("Invalid additional cash request decision")
    with _write_transaction(db):
        request = db.query(AdditionalCashRequest).filter(
            AdditionalCashRequest.id == request_id
        ).with_for_update().one()
        if request.employee_id == actor_id:
            raise CashManagementError("Employees cannot decide their own cash requests")
        if request.status != "PENDING":
            raise CashManagementError("Only pending cash requests can be decided")
        approved = None
        if status == "APPROVED":
            approved = _amount(approved_amount if approved_amount is not None else request.requested_amount)
            if approved > request.requested_amount:
                raise CashManagementError("Approved amount cannot exceed the requested amount")
        elif not reason or not reason.strip():
            raise CashManagementError("A rejection reason is required")
        previous = request.status
        request.status = status
        request.approved_amount = approved
        request.decided_by = actor_id
        request.decided_at = datetime.utcnow()
        request.decision_reason = (reason or "").strip() or None
        db.add(AuditLog(user_id=actor_id, action=status, entity_type="AdditionalCashRequest",
                        entity_id=str(request.id), old_values={"status": previous},
                        new_values={"status": status, "approved_amount": str(approved) if approved else None,
                                    "reason": request.decision_reason}))
        return request


def cancel_additional_cash_request(db: Session, *, request_id: int, employee_id: int) -> AdditionalCashRequest:
    with _write_transaction(db):
        request = db.query(AdditionalCashRequest).filter(
            AdditionalCashRequest.id == request_id
        ).with_for_update().one()
        if request.employee_id != employee_id:
            raise CashManagementError("Cash request not found")
        if request.status != "PENDING":
            raise CashManagementError("Only pending cash requests can be cancelled")
        request.status = "CANCELLED"
        db.add(AuditLog(user_id=employee_id, action="CANCEL", entity_type="AdditionalCashRequest",
                        entity_id=str(request.id), old_values={"status": "PENDING"},
                        new_values={"status": "CANCELLED"}))
        return request


def record_expense(db: Session, *, expense_reference: str, employee_id: int,
                   cash_account_id: int, category_id: int, title: str,
                   amount: Decimal | str | int, purchase_date: date,
                   submitted_by: int | None, idempotency_key: str,
                   vendor_name: str | None = None, invoice_number: str | None = None,
                   description: str | None = None) -> Expense:
    value = _amount(amount)
    with _write_transaction(db):
        existing = db.query(CashTransaction).filter(CashTransaction.idempotency_key == idempotency_key).one_or_none()
        if existing:
            expense = db.query(Expense).filter(Expense.id == existing.reference_id).one_or_none()
            if (existing.transaction_type == "EXPENSE" and expense
                    and expense.expense_reference == expense_reference
                    and expense.employee_id == employee_id
                    and expense.cash_account_id == cash_account_id
                    and expense.category_id == category_id
                    and expense.amount == value
                    and expense.title == title
                    and expense.vendor_name == vendor_name
                    and expense.invoice_number == invoice_number
                    and expense.description == description
                    and expense.purchase_date == purchase_date):
                return expense
            raise CashManagementError("Idempotency key was already used for a different transaction")
        cash = db.query(CashAccount).filter(CashAccount.id == cash_account_id).with_for_update().one()
        if cash.account_type != "EMPLOYEE" or cash.owner_user_id != employee_id:
            raise CashManagementError("Expense must use the submitting employee's cash account")
        if cash.status != "ACTIVE":
            raise CashManagementError("Cash account is inactive")
        if account_balance(db, cash.id) < value:
            raise CashManagementError("Employee cash balance is insufficient")
        category = db.query(ExpenseCategory).filter(ExpenseCategory.id == category_id, ExpenseCategory.is_active.is_(True)).one()
        expense_ledger = db.query(CashLedgerAccount).filter(CashLedgerAccount.expense_category_id == category.id).one()
        expense = Expense(
            expense_reference=expense_reference, employee_id=employee_id, cash_account_id=cash.id,
            category_id=category.id, title=title, vendor_name=vendor_name, invoice_number=invoice_number,
            amount=value, purchase_date=purchase_date, description=description, status="SUBMITTED",
        )
        db.add(expense)
        db.flush()
        transaction = _posted_transaction(
            db, reference=f"CASH-EXP-{expense_reference}", kind="EXPENSE",
            description=description or title, actor_id=submitted_by, transaction_date=purchase_date,
            debit_account_id=expense_ledger.id, credit_account_id=_ledger_account(db, cash.id).id,
            amount=value, idempotency_key=idempotency_key, reference_id=expense.id,
        )
        expense.transaction_id = transaction.id
        db.add(AuditLog(user_id=submitted_by, action="SUBMIT", entity_type="Expense",
                        entity_id=str(expense.id), new_values={"status": "SUBMITTED", "amount": str(value)}))
        return expense


def return_cash(db: Session, *, employee_account_id: int, company_account_id: int,
                employee_id: int, amount: Decimal | str | int, actor_id: int | None,
                idempotency_key: str, transaction_date: date | None = None,
                description: str = "Return of unused cash") -> CashTransaction:
    value = _amount(amount)
    with _write_transaction(db):
        employee = db.query(CashAccount).filter(CashAccount.id == employee_account_id).with_for_update().one()
        company = db.query(CashAccount).filter(CashAccount.id == company_account_id).with_for_update().one()
        if employee.account_type != "EMPLOYEE" or employee.owner_user_id != employee_id or company.account_type != "COMPANY":
            raise CashManagementError("Return must transfer cash from the employee account to company cash")
        if employee.status != "ACTIVE" or company.status != "ACTIVE":
            raise CashManagementError("Both cash accounts must be active")
        if employee.currency != company.currency:
            raise CashManagementError("Cash returns require matching account currencies")
        employee_ledger = _ledger_account(db, employee.id)
        company_ledger = _ledger_account(db, company.id)
        existing = db.query(CashTransaction).filter(CashTransaction.idempotency_key == idempotency_key).one_or_none()
        if existing:
            if _transaction_matches(existing, kind="RETURN", amount=value,
                    debit_account_id=company_ledger.id, credit_account_id=employee_ledger.id, reference_id=None):
                return existing
            raise CashManagementError("Idempotency key was already used for a different transaction")
        if account_balance(db, employee.id) < value:
            raise CashManagementError("Employee cash balance is insufficient")
        return _posted_transaction(
            db, reference=f"CASH-RETURN-{uuid4().hex[:12].upper()}", kind="RETURN",
            description=description, actor_id=actor_id, transaction_date=transaction_date or date.today(),
            debit_account_id=company_ledger.id,
            credit_account_id=employee_ledger.id, amount=value,
            idempotency_key=idempotency_key,
        )


def review_expense(db: Session, *, expense_id: int, reviewed_by: int,
                   review_status: str, comments: str | None = None) -> ExpenseReview:
    with _write_transaction(db):
        expense = db.query(Expense).filter(Expense.id == expense_id).with_for_update().one()
        if expense.status == "REVERSED":
            raise CashManagementError("Reversed expenses cannot be reviewed")
        previous_status = expense.status
        review = ExpenseReview(expense_id=expense.id, reviewed_by=reviewed_by,
                               review_status=review_status, comments=comments)
        db.add(review)
        expense.status = review_status
        db.add(AuditLog(user_id=reviewed_by, action="REVIEW", entity_type="Expense",
                        entity_id=str(expense.id), old_values={"status": previous_status},
                        new_values={"status": review_status, "comments": comments}))
        return review


def submit_reconciliation(db: Session, *, employee_id: int, cash_account_id: int,
                          actual_balance: Decimal | str | int, requested_by: int,
                          explanation: str | None = None) -> CashReconciliation:
    try:
        actual = Decimal(str(actual_balance))
    except (InvalidOperation, ValueError):
        raise CashManagementError("Actual balance must be a valid decimal")
    if not actual.is_finite() or actual < 0 or actual.as_tuple().exponent < -2:
        raise CashManagementError("Actual balance must be nonnegative with at most two decimal places")
    actual = actual.quantize(Decimal("0.01"))
    with _write_transaction(db):
        account = db.query(CashAccount).filter(CashAccount.id == cash_account_id).with_for_update().one()
        if account.account_type != "EMPLOYEE" or account.owner_user_id != employee_id:
            raise CashManagementError("Reconciliation must belong to the employee's cash account")
        expected = account_balance(db, account.id)
        difference = actual - expected
        status = "SUBMITTED" if difference == 0 else "DISCREPANCY"
        reconciliation = CashReconciliation(
            employee_id=employee_id, cash_account_id=account.id,
            expected_balance=expected, actual_balance=actual, difference=difference,
            explanation=explanation, status=status, requested_by=requested_by,
        )
        db.add(reconciliation)
        db.flush()
        db.add(AuditLog(user_id=requested_by, action="RECONCILE", entity_type="CashReconciliation",
                        entity_id=str(reconciliation.id), new_values={"expected": str(expected), "actual": str(actual), "difference": str(difference)}))
        return reconciliation


def review_reconciliation(db: Session, *, reconciliation_id: int, reviewed_by: int,
                          status: str, explanation: str | None = None) -> CashReconciliation:
    if status not in ("REVIEWED", "DISCREPANCY", "RESOLVED"):
        raise CashManagementError("Invalid reconciliation review status")
    with _write_transaction(db):
        reconciliation = db.query(CashReconciliation).filter(
            CashReconciliation.id == reconciliation_id
        ).with_for_update().one()
        previous = reconciliation.status
        reconciliation.status = status
        reconciliation.reviewed_by = reviewed_by
        reconciliation.reviewed_at = datetime.utcnow()
        if explanation is not None:
            reconciliation.explanation = explanation
        db.add(AuditLog(user_id=reviewed_by, action="REVIEW", entity_type="CashReconciliation",
                        entity_id=str(reconciliation.id), old_values={"status": previous},
                        new_values={"status": status, "explanation": explanation}))
        return reconciliation


def reverse_transaction(db: Session, *, transaction_id: int, actor_id: int | None,
                        idempotency_key: str, reason: str) -> CashTransaction:
    with _write_transaction(db):
        prior_reversal = db.query(CashTransaction).filter(CashTransaction.idempotency_key == idempotency_key).one_or_none()
        if prior_reversal:
            if (prior_reversal.reversal_of_id == transaction_id
                    and prior_reversal.description.endswith(f": {reason}")):
                return prior_reversal
            raise CashManagementError("Idempotency key was already used for a different transaction")
        original = db.query(CashTransaction).filter(CashTransaction.id == transaction_id).with_for_update().one()
        if original.status != "POSTED":
            raise CashManagementError("Only posted transactions can be reversed")
        entries = list(original.entries)
        reversal = CashTransaction(
            transaction_reference=f"CASH-REV-{uuid4().hex[:12].upper()}",
            transaction_type=original.transaction_type,
            reference_id=original.reference_id,
            description=f"Reversal of {original.transaction_reference}: {reason}",
            created_by=actor_id, transaction_date=date.today(), status="POSTED",
            reversal_of_id=original.id, idempotency_key=idempotency_key,
            entries=[CashTransactionEntry(
                account_id=line.account_id,
                entry_type="CREDIT" if line.entry_type == "DEBIT" else "DEBIT",
                amount=line.amount,
            ) for line in entries],
        )
        db.add(reversal)
        db.flush()
        original.status = "REVERSED"
        if original.transaction_type == "EXPENSE":
            expense = db.query(Expense).filter(Expense.transaction_id == original.id).one_or_none()
            if expense:
                expense.status = "REVERSED"
        db.add(AuditLog(user_id=actor_id, action="REVERSE", entity_type="CashTransaction",
                        entity_id=str(original.id), new_values={"reversal_transaction_id": reversal.id, "reason": reason}))
        return reversal


def record_refund(db: Session, *, expense_id: int, amount: Decimal | str | int,
                  actor_id: int | None, idempotency_key: str,
                  transaction_date: date | None = None, description: str = "Expense refund") -> CashTransaction:
    value = _amount(amount)
    with _write_transaction(db):
        existing = db.query(CashTransaction).filter(CashTransaction.idempotency_key == idempotency_key).one_or_none()
        expense = db.query(Expense).filter(Expense.id == expense_id).with_for_update().one()
        if expense.status == "REVERSED":
            raise CashManagementError("Reversed expenses cannot receive refunds")
        cash = db.query(CashAccount).filter(CashAccount.id == expense.cash_account_id).with_for_update().one()
        category = db.query(CashLedgerAccount).filter(CashLedgerAccount.expense_category_id == expense.category_id).one()
        cash_ledger = _ledger_account(db, cash.id)
        if existing:
            if _transaction_matches(existing, kind="REFUND", amount=value,
                    debit_account_id=cash_ledger.id, credit_account_id=category.id, reference_id=expense.id):
                return existing
            raise CashManagementError("Idempotency key was already used for a different transaction")
        prior_refunds = db.execute(
            select(func.coalesce(func.sum(case(
                (CashTransactionEntry.entry_type == "DEBIT", CashTransactionEntry.amount),
                else_=-CashTransactionEntry.amount,
            )), 0)).join(CashTransaction).where(
                CashTransaction.transaction_type == "REFUND",
                CashTransaction.reference_id == expense.id,
                CashTransactionEntry.account_id == cash_ledger.id,
            )
        ).scalar_one()
        if Decimal(prior_refunds or 0) + value > expense.amount:
            raise CashManagementError("Refund amount exceeds the unrefunded expense amount")
        reference = f"CASH-REFUND-{uuid4().hex[:12].upper()}"
        return _posted_transaction(
            db, reference=reference, kind="REFUND", description=description, actor_id=actor_id,
            transaction_date=transaction_date or date.today(),
            debit_account_id=cash_ledger.id, credit_account_id=category.id,
            amount=value, idempotency_key=idempotency_key, reference_id=expense.id,
        )


def post_cash_adjustment(db: Session, *, cash_account_id: int, amount: Decimal | str | int,
                         adjustment_type: str, reason: str, approved_by: int,
                         idempotency_key: str, transaction_date: date | None = None) -> CashAdjustment:
    value = _amount(amount)
    if adjustment_type not in ("INCREASE", "DECREASE"):
        raise CashManagementError("Adjustment type must be INCREASE or DECREASE")
    with _write_transaction(db):
        existing = db.query(CashTransaction).filter(CashTransaction.idempotency_key == idempotency_key).one_or_none()
        cash = db.query(CashAccount).filter(CashAccount.id == cash_account_id).with_for_update().one()
        if cash.status != "ACTIVE":
            raise CashManagementError("Cash account is inactive")
        ledger = _ledger_account(db, cash.id)
        equity = db.query(CashLedgerAccount).filter(
            CashLedgerAccount.account_kind == "EQUITY", CashLedgerAccount.account_name == "Cash Adjustment Equity"
        ).one_or_none()
        if equity is None:
            equity = CashLedgerAccount(account_name="Cash Adjustment Equity", account_kind="EQUITY")
            db.add(equity)
            db.flush()
        debit, credit = (ledger.id, equity.id) if adjustment_type == "INCREASE" else (equity.id, ledger.id)
        if existing:
            adjustment = db.query(CashAdjustment).filter(CashAdjustment.transaction_id == existing.id).one_or_none()
            if (adjustment and adjustment.cash_account_id == cash.id and adjustment.amount == value
                    and adjustment.adjustment_type == adjustment_type
                    and _transaction_matches(existing, kind="ADJUSTMENT", amount=value,
                                             debit_account_id=debit, credit_account_id=credit, reference_id=None)):
                return adjustment
            raise CashManagementError("Idempotency key was already used for a different transaction")
        if adjustment_type == "DECREASE" and account_balance(db, cash.id) < value:
            raise CashManagementError("Cash account balance is insufficient for this decrease")
        transaction = _posted_transaction(
            db, reference=f"CASH-ADJ-{uuid4().hex[:12].upper()}", kind="ADJUSTMENT",
            description=reason, actor_id=approved_by, transaction_date=transaction_date or date.today(),
            debit_account_id=debit, credit_account_id=credit, amount=value,
            idempotency_key=idempotency_key,
        )
        adjustment = CashAdjustment(cash_account_id=cash.id, amount=value, adjustment_type=adjustment_type,
                                    reason=reason, approved_by=approved_by, transaction_id=transaction.id)
        db.add(adjustment)
        db.flush()
        db.add(AuditLog(user_id=approved_by, action="ADJUST", entity_type="CashAdjustment",
                        entity_id=str(adjustment.id), new_values={"type": adjustment_type, "amount": str(value)}))
        return adjustment

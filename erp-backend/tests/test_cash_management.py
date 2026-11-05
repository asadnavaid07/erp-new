import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal
from pathlib import Path
import tempfile
from threading import Barrier

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from app.database import Base
from app.models.cash_management import (
    CashAccount,
    CashLedgerAccount,
    CashTransaction,
    CashTransactionEntry,
    ExpenseCategory,
)
from app.models.security import User as _IdentityUser
from app.services.cash_management import (
    CashManagementError,
    account_balance,
    acknowledge_allocation,
    create_allocation,
    initialize_company_cash,
    post_allocation,
    record_expense,
    record_refund,
    post_cash_adjustment,
    return_cash,
    reverse_transaction,
    submit_reconciliation,
)


class CashManagementLedgerTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(self.engine)
        self.session = Session(self.engine, expire_on_commit=False)
        company = CashAccount(account_name="Company Cash", account_type="COMPANY")
        employee = CashAccount(account_name="Employee 7", account_type="EMPLOYEE", owner_user_id=7)
        category = ExpenseCategory(category_name="Office Supplies")
        self.session.add_all([company, employee, category])
        self.session.flush()
        self.session.add_all([
            CashLedgerAccount(account_name=company.account_name, account_kind="CASH", cash_account=company),
            CashLedgerAccount(account_name=employee.account_name, account_kind="CASH", cash_account=employee),
            CashLedgerAccount(account_name=category.category_name, account_kind="EXPENSE", expense_category=category),
        ])
        self.session.commit()
        self.company_id = company.id
        self.employee_account_id = employee.id
        self.category_id = category.id

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def test_initialization_allocation_expense_return_and_carry_forward(self):
        initialize_company_cash(self.session, amount="1000.00", actor_id=1, idempotency_key="init-1")
        allocation = create_allocation(
            self.session, allocation_reference="ALLOC-1", employee_id=7,
            source_account_id=self.company_id, destination_account_id=self.employee_account_id,
            amount="300.00", allocation_type="INITIAL", allocation_date=date(2026, 11, 1), created_by=1,
        )
        acknowledge_allocation(self.session, allocation_id=allocation.id)
        post_allocation(self.session, allocation_id=allocation.id, idempotency_key="alloc-1")
        expense = record_expense(
            self.session, expense_reference="EXP-1", employee_id=7,
            cash_account_id=self.employee_account_id, category_id=self.category_id,
            title="Paper", amount="42.50", purchase_date=date(2026, 11, 2),
            submitted_by=7, idempotency_key="expense-1",
        )
        self.assertEqual(expense.status, "SUBMITTED")
        self.assertEqual(account_balance(self.session, self.company_id), Decimal("700.00"))
        self.assertEqual(account_balance(self.session, self.employee_account_id), Decimal("257.50"))
        self.session.rollback()

        reconciliation = submit_reconciliation(
            self.session, employee_id=7, cash_account_id=self.employee_account_id,
            actual_balance="250.00", requested_by=7, explanation="Cash count",
        )
        self.assertEqual(reconciliation.status, "DISCREPANCY")
        self.assertEqual(account_balance(self.session, self.employee_account_id), Decimal("257.50"))
        self.session.rollback()

        return_cash(
            self.session, employee_account_id=self.employee_account_id,
            company_account_id=self.company_id, employee_id=7, amount="10.00",
            actor_id=1, idempotency_key="return-1",
        )
        self.assertEqual(account_balance(self.session, self.company_id), Decimal("710.00"))
        self.assertEqual(account_balance(self.session, self.employee_account_id), Decimal("247.50"))

    def test_insufficient_cash_and_reversal_are_ledger_safe(self):
        initialize_company_cash(self.session, amount="100.00", actor_id=1, idempotency_key="init-2")
        allocation = create_allocation(
            self.session, allocation_reference="ALLOC-2", employee_id=7,
            source_account_id=self.company_id, destination_account_id=self.employee_account_id,
            amount="50.00", allocation_type="MONTHLY", allocation_date=date.today(), created_by=1,
        )
        acknowledge_allocation(self.session, allocation_id=allocation.id)
        post_allocation(self.session, allocation_id=allocation.id, idempotency_key="alloc-2")
        with self.assertRaises(CashManagementError):
            record_expense(
                self.session, expense_reference="EXP-TOO-MUCH", employee_id=7,
                cash_account_id=self.employee_account_id, category_id=self.category_id,
                title="Too much", amount="50.01", purchase_date=date.today(),
                submitted_by=7, idempotency_key="expense-too-much",
            )
        self.assertEqual(account_balance(self.session, self.employee_account_id), Decimal("50.00"))
        self.session.rollback()

        original = self.session.execute(select(CashTransaction).where(CashTransaction.transaction_type == "ALLOCATION")).scalar_one()
        original_id = original.id
        original_entries = self.session.scalar(select(func.count()).select_from(CashTransactionEntry).where(CashTransactionEntry.transaction_id == original.id))
        self.session.rollback()
        reversal = reverse_transaction(self.session, transaction_id=original_id, actor_id=1,
                                       idempotency_key="reverse-1", reason="Entered in error")
        self.session.rollback()
        self.assertEqual(reversal.reversal_of_id, original.id)
        self.assertEqual(original.status, "REVERSED")
        self.assertEqual(self.session.scalar(select(func.count()).select_from(CashTransactionEntry).where(CashTransactionEntry.transaction_id == original.id)), original_entries)
        self.assertEqual(account_balance(self.session, self.employee_account_id), Decimal("0.00"))
        self.assertEqual(account_balance(self.session, self.company_id), Decimal("100.00"))

    def test_refunds_adjustments_and_idempotency(self):
        initialize_company_cash(self.session, amount="200.00", actor_id=1, idempotency_key="init-3")
        allocation = create_allocation(
            self.session, allocation_reference="ALLOC-3", employee_id=7,
            source_account_id=self.company_id, destination_account_id=self.employee_account_id,
            amount="80.00", allocation_type="ADDITIONAL", allocation_date=date.today(), created_by=1,
        )
        acknowledge_allocation(self.session, allocation_id=allocation.id)
        post_allocation(self.session, allocation_id=allocation.id, idempotency_key="alloc-3")
        expense = record_expense(
            self.session, expense_reference="EXP-3", employee_id=7,
            cash_account_id=self.employee_account_id, category_id=self.category_id,
            title="Supplies", amount="20.00", purchase_date=date.today(),
            submitted_by=7, idempotency_key="expense-3",
        )
        self.session.rollback()
        refund = record_refund(self.session, expense_id=expense.id, amount="5.00", actor_id=1,
                               idempotency_key="refund-3")
        duplicate = record_refund(self.session, expense_id=expense.id, amount="5.00", actor_id=1,
                                  idempotency_key="refund-3")
        self.assertEqual(refund.id, duplicate.id)
        with self.assertRaises(CashManagementError):
            record_refund(self.session, expense_id=expense.id, amount="16.00", actor_id=1,
                          idempotency_key="refund-over")
        adjustment = post_cash_adjustment(
            self.session, cash_account_id=self.employee_account_id, amount="2.00",
            adjustment_type="INCREASE", reason="Approved count correction", approved_by=1,
            idempotency_key="adjust-3",
        )
        self.assertEqual(adjustment.amount, Decimal("2.00"))
        self.assertEqual(account_balance(self.session, self.employee_account_id), Decimal("67.00"))

    def test_unbalanced_posted_transaction_is_rejected(self):
        company = self.session.get(CashAccount, self.company_id)
        employee = self.session.get(CashAccount, self.employee_account_id)
        company_ledger = company.ledger_account
        employee_ledger = employee.ledger_account
        company_ledger_id = company_ledger.id
        employee_ledger_id = employee_ledger.id
        self.session.rollback()
        transaction = CashTransaction(
            transaction_reference="BAD-LEDGER-1", transaction_type="ADJUSTMENT",
            description="Should fail", transaction_date=date.today(), status="POSTED",
            entries=[
                CashTransactionEntry(account_id=company_ledger_id, entry_type="DEBIT", amount=Decimal("10.00")),
                CashTransactionEntry(account_id=employee_ledger_id, entry_type="CREDIT", amount=Decimal("9.99")),
            ],
        )
        self.session.add(transaction)
        with self.assertRaisesRegex(ValueError, "balanced debit and credit"):
            self.session.commit()
        self.session.rollback()


class ConcurrentExpenseTests(unittest.TestCase):
    def test_two_simultaneous_expenses_cannot_overspend_ledger_balance(self):
        with tempfile.TemporaryDirectory() as directory:
            engine = create_engine(f"sqlite:///{Path(directory) / 'isolated-cash-test.sqlite'}",
                                   connect_args={"timeout": 10, "check_same_thread": False})
            Base.metadata.create_all(engine)
            try:
                with Session(engine, expire_on_commit=False) as db:
                    company = CashAccount(account_name="Company", account_type="COMPANY")
                    employee = CashAccount(account_name="Employee", account_type="EMPLOYEE", owner_user_id=7)
                    category = ExpenseCategory(category_name="Test expense")
                    db.add_all([company, employee, category]); db.flush()
                    db.add_all([
                        CashLedgerAccount(account_name="Company", account_kind="CASH", cash_account=company),
                        CashLedgerAccount(account_name="Employee", account_kind="CASH", cash_account=employee),
                        CashLedgerAccount(account_name="Test expense", account_kind="EXPENSE", expense_category=category),
                    ])
                    db.commit()
                    initialize_company_cash(db, amount="100.00", actor_id=1, idempotency_key="concurrency-opening")
                    allocation = create_allocation(
                        db, allocation_reference="CONCURRENCY-ALLOC", employee_id=7,
                        source_account_id=company.id, destination_account_id=employee.id,
                        amount="40.00", allocation_type="INITIAL", allocation_date=date.today(), created_by=1,
                    )
                    acknowledge_allocation(db, allocation_id=allocation.id, actor_id=7)
                    post_allocation(db, allocation_id=allocation.id, idempotency_key="concurrency-allocation-post")
                    employee_account_id, category_id = employee.id, category.id

                barrier = Barrier(2)
                def submit(index: int):
                    barrier.wait()
                    with Session(engine, expire_on_commit=False) as db:
                        try:
                            record_expense(
                                db, expense_reference=f"CONCURRENT-EXP-{index}", employee_id=7,
                                cash_account_id=employee_account_id, category_id=category_id,
                                title="Concurrent test", amount="30.00", purchase_date=date.today(),
                                submitted_by=7, idempotency_key=f"concurrent-expense-{index}",
                            )
                            return "posted"
                        except CashManagementError:
                            return "insufficient"

                with ThreadPoolExecutor(max_workers=2) as pool:
                    results = list(pool.map(submit, [1, 2]))
                self.assertCountEqual(results, ["posted", "insufficient"])
                with Session(engine) as db:
                    self.assertEqual(account_balance(db, employee_account_id), Decimal("10.00"))
                    self.assertEqual(db.query(CashTransaction).filter(CashTransaction.transaction_type == "EXPENSE").count(), 1)
            finally:
                engine.dispose()


if __name__ == "__main__":
    unittest.main()

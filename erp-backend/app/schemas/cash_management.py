from datetime import date, datetime
from decimal import Decimal
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")


class Paginated(BaseModel, Generic[T]):
    total: int
    offset: int
    limit: int
    items: list[T]


class CashAccountResponse(BaseModel):
    id: int
    account_name: str
    account_type: str
    owner_user_id: int | None
    owner_username: str | None = None
    owner_email: str | None = None
    currency: str
    status: str
    balance: Decimal
    created_at: datetime


class InitialCash(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    transaction_date: date | None = None


class AllocationCreate(BaseModel):
    employee_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    allocation_type: Literal["INITIAL", "MONTHLY", "ADDITIONAL"]
    allocation_date: date
    description: str | None = Field(default=None, max_length=2000)


class AllocationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    allocation_reference: str
    employee_id: int
    source_account_id: int
    destination_account_id: int
    amount: Decimal
    allocation_type: str
    allocation_date: date
    description: str | None
    status: str
    created_by: int | None
    acknowledged_at: datetime | None
    transaction_id: int | None
    created_at: datetime


class ExpenseCreate(BaseModel):
    cash_account_id: int = Field(gt=0)
    category_id: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=200)
    vendor_name: str | None = Field(default=None, max_length=200)
    invoice_number: str | None = Field(default=None, max_length=100)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    purchase_date: date
    description: str | None = Field(default=None, max_length=4000)


class ExpenseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    expense_reference: str
    employee_id: int
    cash_account_id: int
    category_id: int
    title: str
    vendor_name: str | None
    invoice_number: str | None
    amount: Decimal
    purchase_date: date
    description: str | None
    status: str
    transaction_id: int | None
    submitted_at: datetime
    created_at: datetime


class ExpenseReviewCreate(BaseModel):
    review_status: Literal["REVIEWED", "FLAGGED", "RESOLVED"]
    comments: str | None = Field(default=None, max_length=4000)


class ExpenseReviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    expense_id: int
    reviewed_by: int | None
    review_status: str
    comments: str | None
    reviewed_at: datetime
    created_at: datetime


class EntryResponse(BaseModel):
    id: int
    account_id: int
    account_name: str
    account_kind: str
    entry_type: str
    amount: Decimal


class TransactionResponse(BaseModel):
    id: int
    transaction_reference: str
    transaction_type: str
    reference_id: int | None
    description: str
    created_by: int | None
    transaction_date: date
    status: str
    reversal_of_id: int | None
    created_at: datetime
    entries: list[EntryResponse]


class EmployeeTransactionResponse(TransactionResponse):
    resulting_balance: Decimal


class AdditionalCashRequestCreate(BaseModel):
    requested_amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    reason: str = Field(min_length=3, max_length=4000)
    notes: str | None = Field(default=None, max_length=4000)


class AdditionalCashRequestApprove(BaseModel):
    approved_amount: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=2)
    decision_reason: str | None = Field(default=None, max_length=4000)


class AdditionalCashRequestReject(BaseModel):
    reason: str = Field(min_length=2, max_length=4000)


class AdditionalCashRequestDisburse(BaseModel):
    actual_amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    handover_confirmed: bool


class AdditionalCashRequestResponse(BaseModel):
    id: int
    request_reference: str
    employee_id: int
    employee_username: str
    current_cash_balance: Decimal
    previous_allocations: Decimal
    total_expenses: Decimal
    requested_amount: Decimal
    reason: str
    notes: str | None
    status: str
    requested_at: datetime
    approved_amount: Decimal | None
    decided_by: int | None
    decided_at: datetime | None
    decision_reason: str | None
    allocation_id: int | None
    actual_disbursed_amount: Decimal | None
    disbursed_at: datetime | None


class AdditionalCashRequestAttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    request_id: int
    file_name: str
    file_type: str | None
    file_size: int | None
    file_hash: str
    uploaded_by: int | None
    uploaded_at: datetime


class EmployeeCashDashboard(BaseModel):
    employee_id: int
    username: str
    cash_account_id: int | None
    total_allocated: Decimal
    total_expenses: Decimal
    available_cash: Decimal
    additional_cash_received: Decimal
    pending_additional_requests: int
    recent_transactions: list[EmployeeTransactionResponse]
    recent_expenses: list[ExpenseResponse]


class ReconciliationCreate(BaseModel):
    cash_account_id: int = Field(gt=0)
    actual_balance: Decimal = Field(ge=0, max_digits=18, decimal_places=2)
    explanation: str | None = Field(default=None, max_length=4000)


class ReconciliationReview(BaseModel):
    status: Literal["REVIEWED", "DISCREPANCY", "RESOLVED"]
    explanation: str | None = Field(default=None, max_length=4000)


class ReconciliationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    employee_id: int
    cash_account_id: int
    expected_balance: Decimal
    actual_balance: Decimal
    difference: Decimal
    explanation: str | None
    status: str
    requested_by: int | None
    submitted_at: datetime
    reviewed_by: int | None
    reviewed_at: datetime | None


class ReconciliationRequestCreate(BaseModel):
    employee_id: int = Field(gt=0)
    request_note: str | None = Field(default=None, max_length=2000)


class ReconciliationRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    employee_id: int
    requested_by: int
    request_note: str | None
    status: str
    reconciliation_id: int | None
    requested_at: datetime
    responded_at: datetime | None


class ReturnCreate(BaseModel):
    employee_account_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    description: str = Field(default="Return of unused cash", max_length=2000)


class CashAdjustmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    cash_account_id: int
    amount: Decimal
    adjustment_type: str
    reason: str
    approved_by: int | None
    transaction_id: int
    created_at: datetime


class RefundCreate(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    description: str = Field(default="Expense refund", max_length=2000)


class AdjustmentCreate(BaseModel):
    cash_account_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    adjustment_type: Literal["INCREASE", "DECREASE"]
    reason: str = Field(min_length=2, max_length=2000)


class ReversalCreate(BaseModel):
    reason: str = Field(min_length=2, max_length=2000)


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    category_name: str
    description: str | None
    is_active: bool


class AttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    expense_id: int
    file_name: str
    file_type: str | None
    file_size: int | None
    file_hash: str | None
    uploaded_by: int | None
    uploaded_at: datetime


class DashboardSummary(BaseModel):
    company_cash_balance: Decimal
    employee_cash_balance: Decimal
    active_employee_accounts: int
    pending_expenses: int
    pending_reconciliations: int
    expenses_this_month: Decimal
    total_recorded_expenses: Decimal = Decimal("0.00")
    total_cash_allocated: Decimal = Decimal("0.00")
    employees_holding_cash: int = 0
    total_company_cash: Decimal = Decimal("0.00")
    reconciliation_discrepancies: int = 0


class CashEmployeeResponse(BaseModel):
    id: int
    username: str
    email: str
    department: str | None = None
    cash_account_id: int | None = None
    cash_balance: Decimal = Decimal("0.00")
    account_status: str | None = None

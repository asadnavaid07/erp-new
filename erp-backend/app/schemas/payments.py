from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator


class CompanyCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    base_currency: str = Field(default="PKR", pattern="^[A-Z]{3}$")
    receivable_account_id: int | None = Field(default=None, gt=0)
    payable_account_id: int | None = Field(default=None, gt=0)


class AccountCreate(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=160)
    account_type: str = Field(pattern="^(ASSET|LIABILITY|EQUITY|INCOME|EXPENSE)$")
    currency: str | None = Field(default=None, pattern="^[A-Z]{3}$")
    is_group: bool = False
    is_reconciliation_account: bool = False


class PartyCreate(BaseModel):
    party_type: str = Field(pattern="^(CUSTOMER|SUPPLIER)$")
    name: str = Field(min_length=2, max_length=180)
    currency: str | None = Field(default=None, pattern="^[A-Z]{3}$")


class InvoiceCreate(BaseModel):
    company_id: int = Field(gt=0)
    party_id: int = Field(gt=0)
    number: str = Field(min_length=2, max_length=60)
    invoice_type: str = Field(pattern="^(SALES|PURCHASE)$")
    posting_date: date
    due_date: date
    total_amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    currency: str | None = Field(default=None, pattern="^[A-Z]{3}$")
    settlement_account_id: int = Field(gt=0, description="Receivable account for sales or payable account for purchase")
    offset_account_id: int = Field(gt=0, description="Revenue account for sales or expense/asset account for purchase")
    description: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def valid_dates(self):
        if self.due_date < self.posting_date:
            raise ValueError("Due date must not precede posting date")
        if self.settlement_account_id == self.offset_account_id:
            raise ValueError("Invoice settlement and offset accounts must differ")
        return self


class PaymentRequestCreate(BaseModel):
    company_id: int = Field(gt=0)
    invoice_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    posting_date: date
    remarks: str | None = Field(default=None, max_length=2000)


class PaymentAllocationInput(BaseModel):
    invoice_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)


class PaymentEntryCreate(BaseModel):
    company_id: int = Field(gt=0)
    payment_type: str = Field(pattern="^(RECEIVE|PAY|INTERNAL_TRANSFER)$")
    posting_date: date
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    currency: str | None = Field(default=None, pattern="^[A-Z]{3}$")
    party_id: int | None = Field(default=None, gt=0)
    account_id: int = Field(gt=0, description="Bank/cash account used for Receive or Pay")
    transfer_target_account_id: int | None = Field(default=None, gt=0)
    allocations: list[PaymentAllocationInput] = Field(default_factory=list, max_length=100)
    payment_request_id: int | None = Field(default=None, gt=0)
    reference_number: str | None = Field(default=None, max_length=100)
    reference_date: date | None = None
    mode_of_payment: str | None = Field(default=None, max_length=40)
    remarks: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def payment_shape(self):
        if self.payment_type == "INTERNAL_TRANSFER":
            if self.party_id or self.allocations or not self.transfer_target_account_id:
                raise ValueError("Internal transfer needs a destination account and cannot have party or invoice allocations")
            if self.account_id == self.transfer_target_account_id:
                raise ValueError("Source and destination accounts must differ")
        elif not self.party_id or self.transfer_target_account_id:
            raise ValueError("Receive and Pay need a party and cannot have a transfer destination")
        if len({item.invoice_id for item in self.allocations}) != len(self.allocations):
            raise ValueError("An invoice may appear only once in payment allocations")
        if sum((item.amount for item in self.allocations), Decimal("0")) > self.amount:
            raise ValueError("Allocated amount cannot exceed the payment amount")
        return self


class PaymentOrderCreate(BaseModel):
    company_id: int = Field(gt=0)
    supplier_id: int = Field(gt=0)
    account_id: int = Field(gt=0)
    posting_date: date
    invoices: list[PaymentAllocationInput] = Field(min_length=1, max_length=100)
    mode_of_payment: str | None = Field(default=None, max_length=40)
    remarks: str | None = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def unique_invoices(self):
        if len({item.invoice_id for item in self.invoices}) != len(self.invoices):
            raise ValueError("An invoice may appear only once in a payment order")
        return self


class ReconciliationCreate(BaseModel):
    company_id: int = Field(gt=0)
    payment_id: int = Field(gt=0)
    allocations: list[PaymentAllocationInput] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def unique_invoices(self):
        if len({item.invoice_id for item in self.allocations}) != len(self.allocations):
            raise ValueError("An invoice may appear only once in a reconciliation")
        return self

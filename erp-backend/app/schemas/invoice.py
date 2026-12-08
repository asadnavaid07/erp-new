from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class InvoiceCreate(BaseModel):
    invoice_type: str = Field(default="Sales Invoice", max_length=50)
    party_name: str = Field(min_length=2, max_length=200)
    posting_date: date | None = None
    due_date: date | None = None
    company: str = Field(default="Al-Rahim Group of Companies", max_length=100)
    currency: str = Field(default="PKR", max_length=10)
    net_total: Decimal = Field(default=Decimal("0.00"), ge=0)
    tax_rate: Decimal = Field(default=Decimal("18.00"), ge=0)
    grand_total: Decimal | None = None
    payment_terms: str = Field(default="Net 30 Days", max_length=100)
    remarks: str | None = None
    status: str = Field(default="Draft", max_length=50)


class InvoiceUpdate(BaseModel):
    party_name: str | None = Field(default=None, min_length=2, max_length=200)
    posting_date: date | None = None
    due_date: date | None = None
    company: str | None = Field(default=None, max_length=100)
    net_total: Decimal | None = Field(default=None, ge=0)
    tax_rate: Decimal | None = Field(default=None, ge=0)
    grand_total: Decimal | None = Field(default=None, ge=0)
    paid_amount: Decimal | None = Field(default=None, ge=0)
    payment_terms: str | None = Field(default=None, max_length=100)
    remarks: str | None = None
    status: str | None = Field(default=None, max_length=50)


class InvoiceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    invoice_number: str
    invoice_type: str
    party_name: str
    party_type: str
    posting_date: date
    due_date: date | None
    company: str
    currency: str
    net_total: Decimal
    tax_rate: Decimal
    tax_amount: Decimal
    grand_total: Decimal
    paid_amount: Decimal
    outstanding_amount: Decimal
    status: str
    payment_terms: str
    remarks: str | None
    created_at: datetime
    updated_at: datetime


class InvoiceSummaryResponse(BaseModel):
    total_receivables: Decimal
    total_payables: Decimal
    total_invoices_count: int
    unpaid_count: int
    overdue_count: int
    paid_count: int

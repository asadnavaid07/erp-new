from datetime import date, datetime
from decimal import Decimal
from typing import Any
from pydantic import BaseModel, Field


class AccountBase(BaseModel):
    account_code: str = Field(..., max_length=30)
    account_name: str = Field(..., max_length=200)
    parent_code: str | None = None
    parent_name: str | None = None
    root_type: str = Field(..., max_length=50)
    account_type: str = Field(default="Ledger", max_length=100)
    currency: str = Field(default="PKR", max_length=10)
    is_group: bool = False
    balance: Decimal = Decimal("0.00")
    company: str = Field(default="Al-Rahim Group of Companies", max_length=100)
    status: str = Field(default="Active", max_length=30)


class AccountCreate(AccountBase):
    pass


class AccountUpdate(BaseModel):
    account_name: str | None = None
    parent_code: str | None = None
    parent_name: str | None = None
    root_type: str | None = None
    account_type: str | None = None
    currency: str | None = None
    is_group: bool | None = None
    status: str | None = None


class AccountResponse(AccountBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class JournalEntryItemBase(BaseModel):
    account_code: str = Field(..., max_length=30)
    account_name: str = Field(..., max_length=200)
    party_type: str | None = None
    party: str | None = None
    debit: Decimal = Decimal("0.00")
    credit: Decimal = Decimal("0.00")
    user_remark: str | None = None


class JournalEntryItemCreate(JournalEntryItemBase):
    pass


class JournalEntryItemResponse(JournalEntryItemBase):
    id: int
    journal_entry_id: int

    class Config:
        from_attributes = True


class JournalEntryBase(BaseModel):
    voucher_type: str = Field(default="Journal Entry", max_length=50)
    posting_date: date = Field(default_factory=date.today)
    company: str = Field(default="Al-Rahim Group of Companies", max_length=100)
    reference_no: str | None = None
    reference_date: date | None = None
    user_remarks: str | None = None


class JournalEntryCreate(JournalEntryBase):
    items: list[JournalEntryItemCreate] = Field(..., min_length=2)


class JournalEntryUpdate(BaseModel):
    voucher_type: str | None = None
    posting_date: date | None = None
    reference_no: str | None = None
    reference_date: date | None = None
    user_remarks: str | None = None
    items: list[JournalEntryItemCreate] | None = None


class JournalEntryResponse(JournalEntryBase):
    id: int
    entry_number: str
    total_debit: Decimal
    total_credit: Decimal
    difference: Decimal
    status: str
    created_at: datetime
    updated_at: datetime
    items: list[JournalEntryItemResponse] = []

    class Config:
        from_attributes = True


class GeneralLedgerRow(BaseModel):
    posting_date: str
    account_code: str
    account_name: str
    voucher_type: str
    voucher_no: str
    party: str | None = None
    remarks: str | None = None
    debit: float
    credit: float
    balance: float


class TrialBalanceRow(BaseModel):
    account_code: str
    account_name: str
    root_type: str
    is_group: bool
    opening_balance: float
    debit: float
    credit: float
    closing_balance: float


class BalanceSheetItem(BaseModel):
    account_code: str
    account_name: str
    amount: float


class BalanceSheetSection(BaseModel):
    title: str
    items: list[BalanceSheetItem]
    total: float


class BalanceSheetReport(BaseModel):
    as_of_date: str
    assets: list[BalanceSheetSection]
    total_assets: float
    liabilities: list[BalanceSheetSection]
    total_liabilities: float
    equity: list[BalanceSheetSection]
    total_equity: float
    total_liabilities_and_equity: float
    is_balanced: bool


class ProfitLossSection(BaseModel):
    title: str
    items: list[BalanceSheetItem]
    total: float


class ProfitLossReport(BaseModel):
    period: str
    from_date: str
    to_date: str
    revenue_sections: list[ProfitLossSection]
    total_revenue: float
    cogs_sections: list[ProfitLossSection]
    total_cogs: float
    gross_profit: float
    gross_margin_pct: float
    expense_sections: list[ProfitLossSection]
    total_expenses: float
    operating_profit: float
    net_profit: float


class ARAPRow(BaseModel):
    party_name: str
    account_name: str
    total_amount: float
    paid_amount: float
    outstanding_amount: float
    age_0_30: float
    age_31_60: float
    age_61_90: float
    age_90_plus: float
    status: str


class AccountsDashboardResponse(BaseModel):
    kpis: dict[str, Any]
    monthly_trend: list[dict[str, Any]]
    recent_vouchers: list[dict[str, Any]]
    account_distribution: list[dict[str, Any]]

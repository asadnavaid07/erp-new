
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class AssetCreate(BaseModel):
    asset_name: str = Field(min_length=2, max_length=200)
    asset_category: str = Field(min_length=2, max_length=100)
    location: str = Field(min_length=2, max_length=200)
    available_for_use_date: date | None = None
    gross_purchase_amount: Decimal = Field(ge=0)
    status: str = Field(default="Draft", max_length=50)


class AssetUpdate(BaseModel):
    asset_name: str | None = Field(default=None, min_length=2, max_length=200)
    asset_category: str | None = Field(default=None, min_length=2, max_length=100)
    location: str | None = Field(default=None, min_length=2, max_length=200)
    available_for_use_date: date | None = None
    gross_purchase_amount: Decimal | None = Field(default=None, ge=0)
    status: str | None = Field(default=None, max_length=50)


class AssetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_code: str
    asset_name: str
    asset_category: str
    location: str
    available_for_use_date: date | None
    gross_purchase_amount: Decimal
    status: str
    created_at: datetime
    updated_at: datetime

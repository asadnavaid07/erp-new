from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ProductCreate(BaseModel):
    sku: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    stock_uom: str = Field(default="Unit", min_length=1, max_length=30)
    standard_cost: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    is_manufactured: bool = False


class WarehouseCreate(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=160)
    location: str | None = Field(default=None, max_length=200)


class StockReceiptCreate(BaseModel):
    product_id: int = Field(gt=0)
    warehouse_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    unit_cost: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=4)
    notes: str = Field(min_length=2, max_length=2000)


class BOMComponentInput(BaseModel):
    product_id: int = Field(gt=0)
    warehouse_id: int | None = Field(default=None, gt=0)
    required_quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    scrap_percent: Decimal = Field(default=Decimal("0"), ge=0, lt=100, max_digits=7, decimal_places=3)
    is_optional: bool = False


class BOMOperationInput(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    workstation_id: int | None = Field(default=None, gt=0)
    expected_minutes: int = Field(default=0, ge=0, le=100000)
    labor_rate_per_hour: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    overhead_per_hour: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    instructions: str | None = Field(default=None, max_length=4000)


class BOMCreate(BaseModel):
    product_id: int = Field(gt=0)
    batch_quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    effective_from: date
    effective_until: date | None = None
    notes: str | None = Field(default=None, max_length=4000)
    components: list[BOMComponentInput] = Field(min_length=1, max_length=100)
    operations: list[BOMOperationInput] = Field(default_factory=list, max_length=50)

    @model_validator(mode="after")
    def validate_unique_components_and_date(self):
        component_ids = [line.product_id for line in self.components]
        if len(component_ids) != len(set(component_ids)):
            raise ValueError("A component may only appear once; combine its quantities")
        if self.effective_until and self.effective_until < self.effective_from:
            raise ValueError("Effective-until must be on or after effective-from")
        if len({line.name.casefold() for line in self.operations}) != len(self.operations):
            raise ValueError("Operation names must be unique within a BOM")
        return self


class BOMUpdate(BaseModel):
    batch_quantity: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=4)
    effective_from: date | None = None
    effective_until: date | None = None
    notes: str | None = Field(default=None, max_length=4000)
    components: list[BOMComponentInput] | None = Field(default=None, min_length=1, max_length=100)
    operations: list[BOMOperationInput] | None = Field(default=None, max_length=50)


class PlanItemInput(BaseModel):
    product_id: int = Field(gt=0)
    bom_id: int = Field(gt=0)
    required_quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    planned_quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    target_date: date


class ProductionPlanCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    warehouse_id: int = Field(gt=0)
    start_date: date
    end_date: date
    priority: str = Field(default="NORMAL", pattern="^(LOW|NORMAL|HIGH|URGENT)$")
    planner_id: int | None = Field(default=None, gt=0)
    notes: str | None = Field(default=None, max_length=4000)
    items: list[PlanItemInput] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def dates_ordered(self):
        if self.end_date < self.start_date:
            raise ValueError("Plan end date must not precede start date")
        if any(item.target_date < self.start_date or item.target_date > self.end_date for item in self.items):
            raise ValueError("Each target date must fall within the plan period")
        return self


class WorkOrderCreate(BaseModel):
    product_id: int = Field(gt=0)
    bom_id: int = Field(gt=0)
    warehouse_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    planned_start: date
    expected_completion: date
    priority: str = Field(default="NORMAL", pattern="^(LOW|NORMAL|HIGH|URGENT)$")
    supervisor_id: int | None = Field(default=None, gt=0)
    notes: str | None = Field(default=None, max_length=4000)
    plan_id: int | None = Field(default=None, gt=0)
    plan_item_id: int | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def dates_ordered(self):
        if self.expected_completion < self.planned_start:
            raise ValueError("Expected completion must not precede planned start")
        if bool(self.plan_id) != bool(self.plan_item_id):
            raise ValueError("Plan and plan line must be supplied together")
        return self


class MaterialQuantityInput(BaseModel):
    material_id: int = Field(gt=0)
    quantity: Decimal = Field(gt=0, max_digits=18, decimal_places=4)


class MaterialActionInput(BaseModel):
    lines: list[MaterialQuantityInput] = Field(min_length=1, max_length=100)
    notes: str | None = Field(default=None, max_length=2000)


class ConsumeMaterialInput(MaterialActionInput):
    scrap_quantity: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=4)


class JobCardAssign(BaseModel):
    workstation_id: int | None = Field(default=None, gt=0)
    assigned_operator_id: int | None = Field(default=None, gt=0)
    planned_start: datetime | None = None
    planned_end: datetime | None = None

    @model_validator(mode="after")
    def dates_ordered(self):
        if self.planned_start and self.planned_end and self.planned_end <= self.planned_start:
            raise ValueError("Planned end must be after planned start")
        return self


class JobOutputInput(BaseModel):
    completed_quantity: Decimal = Field(ge=0, max_digits=18, decimal_places=4)
    rejected_quantity: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=4)
    notes: str | None = Field(default=None, max_length=2000)


class QualityInspectionCreate(BaseModel):
    result: str = Field(pattern="^(PASS|FAIL)$")
    accepted_quantity: Decimal = Field(ge=0, max_digits=18, decimal_places=4)
    rejected_quantity: Decimal = Field(ge=0, max_digits=18, decimal_places=4)
    notes: str | None = Field(default=None, max_length=4000)


class WorkstationCreate(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=160)
    location: str | None = Field(default=None, max_length=200)
    capacity_per_hour: Decimal = Field(default=Decimal("1"), gt=0, max_digits=18, decimal_places=4)
    hourly_cost: Decimal = Field(default=Decimal("0"), ge=0, max_digits=18, decimal_places=2)
    maintenance_due: date | None = None


class DowntimeCreate(BaseModel):
    started_at: datetime
    ended_at: datetime | None = None
    reason: str = Field(min_length=2, max_length=2000)

    @model_validator(mode="after")
    def dates_ordered(self):
        if self.ended_at and self.ended_at <= self.started_at:
            raise ValueError("Downtime end must be after start")
        return self


class MaintenanceCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    due_date: date
    notes: str | None = Field(default=None, max_length=2000)


class MaintenanceComplete(BaseModel):
    notes: str | None = Field(default=None, max_length=2000)

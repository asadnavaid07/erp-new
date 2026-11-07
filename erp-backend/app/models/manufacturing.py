from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, JSON, Numeric, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class ManufacturingProduct(Base):
    __tablename__ = "manufacturing_products"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sku: Mapped[str] = mapped_column(String(80), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    stock_uom: Mapped[str] = mapped_column(String(30), nullable=False, default="Unit", server_default="Unit")
    standard_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0"), server_default="0")
    is_manufactured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("1"))
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class ManufacturingWarehouse(Base):
    __tablename__ = "manufacturing_warehouses"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    location: Mapped[str | None] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("1"))
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class ManufacturingStockMovement(Base):
    __tablename__ = "manufacturing_stock_movements"
    __table_args__ = (
        CheckConstraint("quantity_delta != 0", name="ck_mfg_stock_delta_nonzero"),
        Index("ix_mfg_stock_product_warehouse", "product_id", "warehouse_id", "created_at"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_products.id", ondelete="RESTRICT"), nullable=False)
    warehouse_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_warehouses.id", ondelete="RESTRICT"), nullable=False)
    movement_type: Mapped[str] = mapped_column(String(30), nullable=False)
    quantity_delta: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    reference_type: Mapped[str] = mapped_column(String(40), nullable=False)
    reference_id: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, index=True)


class ManufacturingWorkstation(Base):
    __tablename__ = "manufacturing_workstations"
    __table_args__ = (
        CheckConstraint("status IN ('ACTIVE','MAINTENANCE','INACTIVE')", name="ck_mfg_workstation_status"),
        CheckConstraint("capacity_per_hour > 0", name="ck_mfg_workstation_capacity"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    location: Mapped[str | None] = mapped_column(String(200))
    capacity_per_hour: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("1"), server_default="1")
    hourly_cost: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0"), server_default="0")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ACTIVE", server_default="ACTIVE")
    maintenance_due: Mapped[date | None] = mapped_column(Date)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class ManufacturingBOM(Base):
    __tablename__ = "manufacturing_boms"
    __table_args__ = (
        UniqueConstraint("product_id", "version", name="uq_mfg_bom_product_version"),
        CheckConstraint("batch_quantity > 0", name="ck_mfg_bom_batch_positive"),
        CheckConstraint("status IN ('DRAFT','APPROVED','INACTIVE','ARCHIVED')", name="ck_mfg_bom_status"),
        Index("ix_mfg_bom_product_status", "product_id", "status"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_products.id", ondelete="RESTRICT"), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    batch_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    effective_until: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="DRAFT", server_default="DRAFT")
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class ManufacturingBOMComponent(Base):
    __tablename__ = "manufacturing_bom_components"
    __table_args__ = (
        CheckConstraint("required_quantity > 0", name="ck_mfg_bom_component_positive"),
        CheckConstraint("scrap_percent >= 0 AND scrap_percent < 100", name="ck_mfg_bom_scrap_range"),
        UniqueConstraint("bom_id", "sequence", name="uq_mfg_bom_component_sequence"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    bom_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_boms.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_products.id", ondelete="RESTRICT"), nullable=False)
    warehouse_id: Mapped[int | None] = mapped_column(ForeignKey("manufacturing_warehouses.id", ondelete="RESTRICT"))
    sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    required_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    scrap_percent: Mapped[Decimal] = mapped_column(Numeric(7, 3), nullable=False, default=Decimal("0"), server_default="0")
    is_optional: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))


class ManufacturingBOMOperation(Base):
    __tablename__ = "manufacturing_bom_operations"
    __table_args__ = (
        CheckConstraint("sequence > 0 AND expected_minutes >= 0", name="ck_mfg_operation_sequence_time"),
        UniqueConstraint("bom_id", "sequence", name="uq_mfg_bom_operation_sequence"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    bom_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_boms.id", ondelete="CASCADE"), nullable=False, index=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    workstation_id: Mapped[int | None] = mapped_column(ForeignKey("manufacturing_workstations.id", ondelete="RESTRICT"))
    expected_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    labor_rate_per_hour: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0"), server_default="0")
    overhead_per_hour: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False, default=Decimal("0"), server_default="0")
    instructions: Mapped[str | None] = mapped_column(Text)


class ManufacturingProductionPlan(Base):
    __tablename__ = "manufacturing_production_plans"
    __table_args__ = (CheckConstraint("status IN ('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED','RELEASED','ON_HOLD','CANCELLED')", name="ck_mfg_plan_status"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    warehouse_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_warehouses.id", ondelete="RESTRICT"), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="NORMAL", server_default="NORMAL")
    planner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="DRAFT", server_default="DRAFT")
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class ManufacturingProductionPlanItem(Base):
    __tablename__ = "manufacturing_production_plan_items"
    __table_args__ = (CheckConstraint("required_quantity > 0 AND planned_quantity > 0", name="ck_mfg_plan_item_qty"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_production_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_products.id", ondelete="RESTRICT"), nullable=False)
    bom_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_boms.id", ondelete="RESTRICT"), nullable=False)
    required_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    planned_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    target_date: Mapped[date] = mapped_column(Date, nullable=False)


class ManufacturingWorkOrder(Base):
    __tablename__ = "manufacturing_work_orders"
    __table_args__ = (
        CheckConstraint("quantity > 0 AND produced_quantity >= 0 AND rejected_quantity >= 0", name="ck_mfg_work_order_qty"),
        CheckConstraint("status IN ('DRAFT','PENDING_APPROVAL','APPROVED','RELEASED','IN_PROGRESS','ON_HOLD','PARTIALLY_COMPLETED','COMPLETED','CANCELLED')", name="ck_mfg_work_order_status"),
        Index("ix_mfg_work_order_status_dates", "status", "planned_start", "expected_completion"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    plan_id: Mapped[int | None] = mapped_column(ForeignKey("manufacturing_production_plans.id", ondelete="RESTRICT"), index=True)
    plan_item_id: Mapped[int | None] = mapped_column(ForeignKey("manufacturing_production_plan_items.id", ondelete="RESTRICT"))
    product_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_products.id", ondelete="RESTRICT"), nullable=False)
    bom_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_boms.id", ondelete="RESTRICT"), nullable=False)
    warehouse_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_warehouses.id", ondelete="RESTRICT"), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    produced_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    accepted_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    rejected_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    received_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    planned_start: Mapped[date] = mapped_column(Date, nullable=False)
    expected_completion: Mapped[date] = mapped_column(Date, nullable=False)
    actual_completion: Mapped[datetime | None] = mapped_column(DateTime)
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="NORMAL", server_default="NORMAL")
    supervisor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="DRAFT", server_default="DRAFT")
    quality_status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING", server_default="PENDING")
    bom_snapshot: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class ManufacturingWorkOrderMaterial(Base):
    __tablename__ = "manufacturing_work_order_materials"
    __table_args__ = (UniqueConstraint("work_order_id", "product_id", "warehouse_id", name="uq_mfg_wo_material"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    work_order_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_work_orders.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_products.id", ondelete="RESTRICT"), nullable=False)
    warehouse_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_warehouses.id", ondelete="RESTRICT"), nullable=False)
    required_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    reserved_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    issued_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    consumed_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    returned_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    scrap_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    unit_cost_snapshot: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")


class ManufacturingJobCard(Base):
    __tablename__ = "manufacturing_job_cards"
    __table_args__ = (
        CheckConstraint("sequence > 0 AND quantity_to_process > 0 AND completed_quantity >= 0 AND rejected_quantity >= 0", name="ck_mfg_job_card_qty"),
        UniqueConstraint("work_order_id", "sequence", name="uq_mfg_job_card_sequence"),
        Index("ix_mfg_job_card_status_dates", "status", "planned_start", "planned_end"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    work_order_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_work_orders.id", ondelete="CASCADE"), nullable=False, index=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    operation: Mapped[str] = mapped_column(String(160), nullable=False)
    workstation_id: Mapped[int | None] = mapped_column(ForeignKey("manufacturing_workstations.id", ondelete="RESTRICT"))
    assigned_operator_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    planned_start: Mapped[datetime | None] = mapped_column(DateTime)
    planned_end: Mapped[datetime | None] = mapped_column(DateTime)
    actual_start: Mapped[datetime | None] = mapped_column(DateTime)
    actual_end: Mapped[datetime | None] = mapped_column(DateTime)
    expected_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    quantity_to_process: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    completed_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    rejected_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False, default=Decimal("0"), server_default="0")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING", server_default="PENDING")
    instructions: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)


class ManufacturingJobTimeLog(Base):
    __tablename__ = "manufacturing_job_time_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_card_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_job_cards.id", ondelete="CASCADE"), nullable=False, index=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime)
    notes: Mapped[str | None] = mapped_column(Text)


class ManufacturingDowntime(Base):
    __tablename__ = "manufacturing_downtime"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workstation_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_workstations.id", ondelete="RESTRICT"), nullable=False, index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    reported_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class ManufacturingQualityInspection(Base):
    __tablename__ = "manufacturing_quality_inspections"
    __table_args__ = (
        CheckConstraint("accepted_quantity >= 0 AND rejected_quantity >= 0", name="ck_mfg_quality_qty"),
        CheckConstraint("result IN ('PASS','FAIL')", name="ck_mfg_quality_result"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    number: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    work_order_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_work_orders.id", ondelete="RESTRICT"), nullable=False, index=True)
    result: Mapped[str] = mapped_column(String(10), nullable=False)
    accepted_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    rejected_quantity: Mapped[Decimal] = mapped_column(Numeric(18, 4), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    inspected_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    inspected_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)


class ManufacturingActivity(Base):
    __tablename__ = "manufacturing_activity"
    __table_args__ = (Index("ix_mfg_activity_entity", "entity_type", "entity_id", "created_at"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    action: Mapped[str] = mapped_column(String(50), nullable=False)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    old_values: Mapped[dict | None] = mapped_column(JSON)
    new_values: Mapped[dict | None] = mapped_column(JSON)
    remarks: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow, index=True)


class ManufacturingMaintenance(Base):
    __tablename__ = "manufacturing_maintenance"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    workstation_id: Mapped[int] = mapped_column(ForeignKey("manufacturing_workstations.id", ondelete="RESTRICT"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=datetime.utcnow)

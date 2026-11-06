from contextlib import contextmanager
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import func, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import NoResultFound

from app.models.manufacturing import (
    ManufacturingActivity, ManufacturingBOM, ManufacturingBOMComponent, ManufacturingBOMOperation,
    ManufacturingDowntime, ManufacturingJobCard, ManufacturingJobTimeLog, ManufacturingMaintenance,
    ManufacturingProduct, ManufacturingProductionPlan, ManufacturingProductionPlanItem,
    ManufacturingQualityInspection, ManufacturingStockMovement, ManufacturingWarehouse,
    ManufacturingWorkOrder, ManufacturingWorkOrderMaterial, ManufacturingWorkstation,
)
from app.models.security import User


class ManufacturingError(Exception):
    pass


@contextmanager
def _write(db: Session):
    if db.in_transaction():
        if db.new or db.dirty or db.deleted:
            raise ManufacturingError("Pending database changes must be saved before a manufacturing operation")
        db.rollback()
    try:
        if db.get_bind().dialect.name == "sqlite":
            db.execute(text("BEGIN IMMEDIATE"))
        else:
            db.begin()
        yield
        db.commit()
    except Exception:
        db.rollback()
        raise


def _decimal(value) -> Decimal:
    return Decimal(str(value or 0))


def _json_safe(value):
    if isinstance(value, Decimal): return str(value)
    if isinstance(value, (date, datetime)): return value.isoformat()
    if isinstance(value, dict): return {key:_json_safe(item) for key,item in value.items()}
    if isinstance(value, (list, tuple)): return [_json_safe(item) for item in value]
    return value


def _next(db: Session, model, prefix: str) -> str:
    number = (db.query(func.max(model.id)).scalar() or 0) + 1
    # Multiple generated rows (for example the operations on one released
    # work order) may still be pending and have no database id yet.
    number += sum(1 for row in db.new if isinstance(row, model))
    return f"{prefix}-{number:06d}"


def _active_product(db: Session, product_id: int) -> ManufacturingProduct:
    product = db.query(ManufacturingProduct).filter_by(id=product_id, is_active=True).one_or_none()
    if product is None:
        raise ManufacturingError("Active product not found")
    return product


def _active_warehouse(db: Session, warehouse_id: int) -> ManufacturingWarehouse:
    warehouse = db.query(ManufacturingWarehouse).filter_by(id=warehouse_id, is_active=True).one_or_none()
    if warehouse is None:
        raise ManufacturingError("Active warehouse not found")
    return warehouse


def _record(db: Session, actor_id: int | None, kind: str, entity_id: int, action: str,
            old=None, new=None, remarks: str | None = None):
    db.add(ManufacturingActivity(entity_type=kind, entity_id=entity_id, action=action,
                                 actor_id=actor_id, old_values=old, new_values=new, remarks=remarks))


def stock_balance(db: Session, product_id: int, warehouse_id: int) -> Decimal:
    value = db.query(func.coalesce(func.sum(ManufacturingStockMovement.quantity_delta), 0)).filter_by(
        product_id=product_id, warehouse_id=warehouse_id
    ).scalar()
    return _decimal(value).quantize(Decimal("0.0001"))


def reserved_balance(db: Session, product_id: int, warehouse_id: int, exclude_work_order: int | None = None) -> Decimal:
    query = db.query(func.coalesce(func.sum(ManufacturingWorkOrderMaterial.reserved_quantity), 0)).join(
        ManufacturingWorkOrder, ManufacturingWorkOrder.id == ManufacturingWorkOrderMaterial.work_order_id
    ).filter(ManufacturingWorkOrderMaterial.product_id == product_id,
             ManufacturingWorkOrderMaterial.warehouse_id == warehouse_id,
             ManufacturingWorkOrder.status.in_(["RELEASED", "IN_PROGRESS", "ON_HOLD", "PARTIALLY_COMPLETED"]))
    if exclude_work_order:
        query = query.filter(ManufacturingWorkOrder.id != exclude_work_order)
    return _decimal(query.scalar()).quantize(Decimal("0.0001"))


def available_stock(db: Session, product_id: int, warehouse_id: int, exclude_work_order: int | None = None) -> Decimal:
    return stock_balance(db, product_id, warehouse_id) - reserved_balance(db, product_id, warehouse_id, exclude_work_order)


def create_product(db: Session, actor_id: int, data) -> ManufacturingProduct:
    try:
        with _write(db):
            if db.query(ManufacturingProduct).filter(func.lower(ManufacturingProduct.sku) == data.sku.casefold()).first():
                raise ManufacturingError("SKU already exists")
            item = ManufacturingProduct(**data.model_dump(), created_by=actor_id)
            db.add(item)
            db.flush()
            _record(db, actor_id, "PRODUCT", item.id, "CREATE", new={"sku": item.sku, "name": item.name})
            return item
    except IntegrityError as exc:
        raise ManufacturingError("SKU already exists") from exc


def create_warehouse(db: Session, actor_id: int, data) -> ManufacturingWarehouse:
    try:
        with _write(db):
            if db.query(ManufacturingWarehouse).filter(func.lower(ManufacturingWarehouse.code) == data.code.casefold()).first():
                raise ManufacturingError("Warehouse code already exists")
            row = ManufacturingWarehouse(**data.model_dump(), created_by=actor_id)
            db.add(row)
            db.flush()
            _record(db, actor_id, "WAREHOUSE", row.id, "CREATE", new={"code": row.code})
            return row
    except IntegrityError as exc:
        raise ManufacturingError("Warehouse code already exists") from exc


def receive_stock(db: Session, actor_id: int, *, product_id: int, warehouse_id: int,
                  quantity: Decimal, unit_cost: Decimal, notes: str) -> ManufacturingStockMovement:
    if quantity <= 0 or unit_cost < 0:
        raise ManufacturingError("Receipt quantity must be positive and unit cost cannot be negative")
    with _write(db):
        item = _active_product(db, product_id)
        _active_warehouse(db, warehouse_id)
        row = ManufacturingStockMovement(product_id=product_id, warehouse_id=warehouse_id,
            movement_type="RECEIPT", quantity_delta=quantity, unit_cost=unit_cost,
            reference_type="STOCK_RECEIPT", notes=notes, created_by=actor_id)
        db.add(row)
        db.flush()
        _record(db, actor_id, "STOCK", row.id, "RECEIPT", new={"sku": item.sku, "quantity": str(quantity), "warehouse_id": warehouse_id}, remarks=notes)
        return row


def _bom_detail(db: Session, bom: ManufacturingBOM) -> dict:
    item = db.get(ManufacturingProduct, bom.product_id)
    components = db.query(ManufacturingBOMComponent).filter_by(bom_id=bom.id).order_by(ManufacturingBOMComponent.sequence).all()
    operations = db.query(ManufacturingBOMOperation).filter_by(bom_id=bom.id).order_by(ManufacturingBOMOperation.sequence).all()
    component_rows = []
    material_cost = Decimal("0")
    for component in components:
        product = db.get(ManufacturingProduct, component.product_id)
        qty = component.required_quantity * (Decimal("1") + component.scrap_percent / Decimal("100"))
        cost = qty * product.standard_cost
        material_cost += cost
        component_rows.append({"id": component.id, "product_id": product.id, "sku": product.sku,
            "name": product.name, "uom": product.stock_uom, "warehouse_id": component.warehouse_id,
            "required_quantity": component.required_quantity, "scrap_percent": component.scrap_percent,
            "is_optional": component.is_optional, "estimated_quantity": qty, "unit_cost": product.standard_cost,
            "estimated_cost": cost})
    operation_rows = []
    operation_cost = Decimal("0")
    for op in operations:
        station = db.get(ManufacturingWorkstation, op.workstation_id) if op.workstation_id else None
        hours = Decimal(op.expected_minutes) / Decimal("60")
        cost = hours * (op.labor_rate_per_hour + op.overhead_per_hour + (station.hourly_cost if station else 0))
        operation_cost += cost
        operation_rows.append({"id": op.id, "sequence": op.sequence, "name": op.name,
            "workstation_id": op.workstation_id, "workstation_name": station.name if station else None,
            "expected_minutes": op.expected_minutes, "labor_rate_per_hour": op.labor_rate_per_hour,
            "overhead_per_hour": op.overhead_per_hour, "estimated_cost": cost, "instructions": op.instructions})
    return {"id": bom.id, "number": bom.number, "product_id": bom.product_id,
        "product_name": item.name if item else None, "sku": item.sku if item else None,
        "version": bom.version, "batch_quantity": bom.batch_quantity, "status": bom.status,
        "effective_from": bom.effective_from, "effective_until": bom.effective_until, "notes": bom.notes,
        "created_by": bom.created_by, "approved_by": bom.approved_by, "approved_at": bom.approved_at,
        "created_at": bom.created_at, "updated_at": bom.updated_at, "components": component_rows,
        "operations": operation_rows, "component_count": len(component_rows),
        "estimated_material_cost": material_cost, "estimated_operation_cost": operation_cost,
        "estimated_total_cost": material_cost + operation_cost,
        "estimated_unit_cost": (material_cost + operation_cost) / bom.batch_quantity}


def _replace_bom_lines(db: Session, bom: ManufacturingBOM, components, operations):
    for row in db.query(ManufacturingBOMComponent).filter_by(bom_id=bom.id).all():
        db.delete(row)
    for row in db.query(ManufacturingBOMOperation).filter_by(bom_id=bom.id).all():
        db.delete(row)
    for index, line in enumerate(components, 1):
        values = line.model_dump() if hasattr(line, "model_dump") else line
        product = _active_product(db, values["product_id"])
        if product.id == bom.product_id:
            raise ManufacturingError("A finished product cannot be its own BOM component")
        if values.get("warehouse_id"):
            _active_warehouse(db, values["warehouse_id"])
        db.add(ManufacturingBOMComponent(bom_id=bom.id, sequence=index, **values))
    for index, line in enumerate(operations, 1):
        values = line.model_dump() if hasattr(line, "model_dump") else line
        if values.get("workstation_id"):
            station = db.get(ManufacturingWorkstation, values["workstation_id"])
            if station is None:
                raise ManufacturingError("Workstation not found")
        db.add(ManufacturingBOMOperation(bom_id=bom.id, sequence=index, **values))


def create_bom(db: Session, actor_id: int, data) -> dict:
    with _write(db):
        product = _active_product(db, data.product_id)
        if not product.is_manufactured:
            raise ManufacturingError("Finished product must be marked as manufactured")
        version = (db.query(func.max(ManufacturingBOM.version)).filter_by(product_id=product.id).scalar() or 0) + 1
        bom = ManufacturingBOM(number=_next(db, ManufacturingBOM, "BOM"), product_id=product.id,
            version=version, batch_quantity=data.batch_quantity, effective_from=data.effective_from,
            effective_until=data.effective_until, notes=data.notes, created_by=actor_id)
        db.add(bom)
        db.flush()
        _replace_bom_lines(db, bom, data.components, data.operations)
        _record(db, actor_id, "BOM", bom.id, "CREATE", new={"number": bom.number, "version": version})
        return _bom_detail(db, bom)


def update_bom(db: Session, actor_id: int, bom_id: int, data) -> dict:
    with _write(db):
        bom = db.get(ManufacturingBOM, bom_id)
        if bom is None:
            raise ManufacturingError("BOM not found")
        if bom.status != "DRAFT":
            raise ManufacturingError("Approved BOMs are immutable; duplicate them to create a controlled revision")
        old = {"batch_quantity": str(bom.batch_quantity), "notes": bom.notes}
        for key, value in data.model_dump(exclude_unset=True, exclude={"components", "operations"}).items():
            setattr(bom, key, value)
        if data.components is not None:
            _replace_bom_lines(db, bom, data.components, data.operations or [])
        elif data.operations is not None:
            existing = [{"product_id": row.product_id, "warehouse_id": row.warehouse_id,
                "required_quantity": row.required_quantity, "scrap_percent": row.scrap_percent,
                "is_optional": row.is_optional} for row in db.query(ManufacturingBOMComponent).filter_by(bom_id=bom.id).all()]
            _replace_bom_lines(db, bom, existing, data.operations)
        _record(db, actor_id, "BOM", bom.id, "UPDATE", old=old, new={"batch_quantity": str(bom.batch_quantity), "notes": bom.notes})
        return _bom_detail(db, bom)


def _has_bom_cycle(db: Session, product_id: int, candidate_components: list[int], visited=None) -> bool:
    """Check whether adding product -> candidate components closes a BOM path."""
    def reaches_target(current: int, seen: set[int]) -> bool:
        if current == product_id: return True
        if current in seen: return False
        seen.add(current)
        for child_bom in db.query(ManufacturingBOM).filter_by(product_id=current, status="APPROVED").all():
            children=[r.product_id for r in db.query(ManufacturingBOMComponent).filter_by(bom_id=child_bom.id).all() if not r.is_optional]
            if any(reaches_target(child,seen.copy()) for child in children): return True
        return False
    return any(reaches_target(child,set()) for child in candidate_components)


def approve_bom(db: Session, actor_id: int, bom_id: int) -> dict:
    with _write(db):
        bom = db.get(ManufacturingBOM, bom_id)
        if bom is None:
            raise ManufacturingError("BOM not found")
        if bom.status != "DRAFT":
            raise ManufacturingError("Only a draft BOM can be approved")
        components = db.query(ManufacturingBOMComponent).filter_by(bom_id=bom.id).all()
        if not components:
            raise ManufacturingError("BOM requires at least one component")
        for other in db.query(ManufacturingBOM).filter_by(product_id=bom.product_id, status="APPROVED").all():
            other_end = other.effective_until or date.max
            this_end = bom.effective_until or date.max
            if bom.effective_from <= other_end and other.effective_from <= this_end:
                raise ManufacturingError("Another approved BOM version overlaps this effective period")
        child_ids = [r.product_id for r in components if not r.is_optional]
        if _has_bom_cycle(db, bom.product_id, child_ids):
            raise ManufacturingError("Circular BOM dependency detected")
        bom.status, bom.approved_by, bom.approved_at = "APPROVED", actor_id, datetime.utcnow()
        _record(db, actor_id, "BOM", bom.id, "APPROVE", old={"status": "DRAFT"}, new={"status": "APPROVED"})
        return _bom_detail(db, bom)


def duplicate_bom(db: Session, actor_id: int, bom_id: int) -> dict:
    with _write(db):
        original = db.get(ManufacturingBOM, bom_id)
        if original is None:
            raise ManufacturingError("BOM not found")
        version = (db.query(func.max(ManufacturingBOM.version)).filter_by(product_id=original.product_id).scalar() or 0) + 1
        copy = ManufacturingBOM(number=_next(db, ManufacturingBOM, "BOM"), product_id=original.product_id,
            version=version, batch_quantity=original.batch_quantity, effective_from=date.today(),
            notes=original.notes, created_by=actor_id)
        db.add(copy)
        db.flush()
        for line in db.query(ManufacturingBOMComponent).filter_by(bom_id=original.id).all():
            db.add(ManufacturingBOMComponent(bom_id=copy.id, product_id=line.product_id,
                warehouse_id=line.warehouse_id, sequence=line.sequence, required_quantity=line.required_quantity,
                scrap_percent=line.scrap_percent, is_optional=line.is_optional))
        for op in db.query(ManufacturingBOMOperation).filter_by(bom_id=original.id).all():
            db.add(ManufacturingBOMOperation(bom_id=copy.id, sequence=op.sequence, name=op.name,
                workstation_id=op.workstation_id, expected_minutes=op.expected_minutes,
                labor_rate_per_hour=op.labor_rate_per_hour, overhead_per_hour=op.overhead_per_hour,
                instructions=op.instructions))
        _record(db, actor_id, "BOM", copy.id, "DUPLICATE", new={"source_bom_id": original.id, "version": version})
        return _bom_detail(db, copy)


def _plan_detail(db: Session, plan: ManufacturingProductionPlan) -> dict:
    warehouse = db.get(ManufacturingWarehouse, plan.warehouse_id)
    rows = []
    for line in db.query(ManufacturingProductionPlanItem).filter_by(plan_id=plan.id).all():
        product, bom = db.get(ManufacturingProduct, line.product_id), db.get(ManufacturingBOM, line.bom_id)
        rows.append({"id": line.id, "product_id": line.product_id, "product_name": product.name,
            "sku": product.sku, "bom_id": line.bom_id, "bom_number": bom.number,
            "required_quantity": line.required_quantity, "planned_quantity": line.planned_quantity,
            "target_date": line.target_date})
    return {"id": plan.id, "number": plan.number, "name": plan.name, "warehouse_id": plan.warehouse_id,
        "warehouse_name": warehouse.name if warehouse else None, "start_date": plan.start_date,
        "end_date": plan.end_date, "priority": plan.priority, "planner_id": plan.planner_id,
        "notes": plan.notes, "status": plan.status, "approved_by": plan.approved_by,
        "approved_at": plan.approved_at, "created_at": plan.created_at, "items": rows}


def create_plan(db: Session, actor_id: int, data) -> dict:
    with _write(db):
        _active_warehouse(db, data.warehouse_id)
        plan = ManufacturingProductionPlan(number=_next(db, ManufacturingProductionPlan, "PP"),
            name=data.name, warehouse_id=data.warehouse_id, start_date=data.start_date, end_date=data.end_date,
            priority=data.priority, planner_id=data.planner_id or actor_id, notes=data.notes, created_by=actor_id)
        db.add(plan); db.flush()
        for row in data.items:
            bom = db.get(ManufacturingBOM, row.bom_id)
            if not bom or bom.status != "APPROVED" or bom.product_id != row.product_id:
                raise ManufacturingError("Each plan line requires its product's approved BOM")
            db.add(ManufacturingProductionPlanItem(plan_id=plan.id, **row.model_dump()))
        _record(db, actor_id, "PRODUCTION_PLAN", plan.id, "CREATE", new={"number": plan.number})
        return _plan_detail(db, plan)


def plan_action(db: Session, actor_id: int, plan_id: int, action: str) -> dict:
    allowed = {"submit": ("DRAFT", "PENDING_APPROVAL"), "approve": ("PENDING_APPROVAL", "APPROVED"),
        "reject": ("PENDING_APPROVAL", "REJECTED"), "release": ("APPROVED", "RELEASED"),
        "hold": (("RELEASED",), "ON_HOLD"), "resume": (("ON_HOLD",), "RELEASED"),
        "cancel": (("DRAFT", "PENDING_APPROVAL", "APPROVED", "ON_HOLD"), "CANCELLED")}
    with _write(db):
        plan = db.get(ManufacturingProductionPlan, plan_id)
        if not plan: raise ManufacturingError("Production plan not found")
        source, target = allowed[action]
        if plan.status not in (source if isinstance(source, tuple) else (source,)):
            raise ManufacturingError(f"Cannot {action} a plan in {plan.status} status")
        old = plan.status; plan.status = target
        if action == "approve": plan.approved_by, plan.approved_at = actor_id, datetime.utcnow()
        _record(db, actor_id, "PRODUCTION_PLAN", plan.id, action.upper(), old={"status": old}, new={"status": target})
        return _plan_detail(db, plan)


def generate_plan_work_orders(db: Session, actor_id: int, plan_id: int) -> list[dict]:
    with _write(db):
        plan=db.get(ManufacturingProductionPlan,plan_id)
        if not plan or plan.status!="APPROVED": raise ManufacturingError("Only an approved plan can generate work orders")
        result=[]
        for line in db.query(ManufacturingProductionPlanItem).filter_by(plan_id=plan.id).all():
            number=_next(db,ManufacturingWorkOrder,"WO")
            bom=db.get(ManufacturingBOM,line.bom_id)
            wo=ManufacturingWorkOrder(number=number,plan_id=plan.id,plan_item_id=line.id,product_id=line.product_id,
                bom_id=bom.id,warehouse_id=plan.warehouse_id,quantity=line.planned_quantity,planned_start=plan.start_date,
                expected_completion=line.target_date,priority=plan.priority,status="DRAFT",bom_snapshot=_json_safe(_bom_detail(db,bom)),created_by=actor_id)
            db.add(wo); db.flush(); result.append(_work_order_detail(db,wo))
        plan.status="RELEASED"
        _record(db,actor_id,"PRODUCTION_PLAN",plan.id,"GENERATE_WORK_ORDERS",new={"count":len(result)})
        return result


def _work_order_detail(db: Session, wo: ManufacturingWorkOrder) -> dict:
    product, bom, warehouse = db.get(ManufacturingProduct, wo.product_id), db.get(ManufacturingBOM, wo.bom_id), db.get(ManufacturingWarehouse, wo.warehouse_id)
    materials=[]
    for m in db.query(ManufacturingWorkOrderMaterial).filter_by(work_order_id=wo.id).all():
        p=db.get(ManufacturingProduct,m.product_id)
        materials.append({"id":m.id,"product_id":m.product_id,"sku":p.sku,"product_name":p.name,"warehouse_id":m.warehouse_id,
            "required_quantity":m.required_quantity,"reserved_quantity":m.reserved_quantity,"issued_quantity":m.issued_quantity,
            "consumed_quantity":m.consumed_quantity,"returned_quantity":m.returned_quantity,"scrap_quantity":m.scrap_quantity,
            "unit_cost_snapshot":m.unit_cost_snapshot})
    cards=[]
    for c in db.query(ManufacturingJobCard).filter_by(work_order_id=wo.id).order_by(ManufacturingJobCard.sequence).all():
        cards.append({"id":c.id,"number":c.number,"sequence":c.sequence,"operation":c.operation,"workstation_id":c.workstation_id,
            "assigned_operator_id":c.assigned_operator_id,"planned_start":c.planned_start,"planned_end":c.planned_end,
            "actual_start":c.actual_start,"actual_end":c.actual_end,"expected_minutes":c.expected_minutes,
            "quantity_to_process":c.quantity_to_process,"completed_quantity":c.completed_quantity,
            "rejected_quantity":c.rejected_quantity,"status":c.status,"instructions":c.instructions})
    return {"id":wo.id,"number":wo.number,"plan_id":wo.plan_id,"product_id":wo.product_id,"product_name":product.name,
        "sku":product.sku,"bom_id":wo.bom_id,"bom_number":bom.number,"warehouse_id":wo.warehouse_id,
        "warehouse_name":warehouse.name,"quantity":wo.quantity,"produced_quantity":wo.produced_quantity,
        "accepted_quantity":wo.accepted_quantity,"rejected_quantity":wo.rejected_quantity,"received_quantity":wo.received_quantity,
        "planned_start":wo.planned_start,"expected_completion":wo.expected_completion,"actual_completion":wo.actual_completion,
        "priority":wo.priority,"supervisor_id":wo.supervisor_id,"status":wo.status,"quality_status":wo.quality_status,
        "notes":wo.notes,"materials":materials,"job_cards":cards,"created_at":wo.created_at}


def create_work_order(db: Session, actor_id: int, data) -> dict:
    with _write(db):
        _active_product(db,data.product_id); _active_warehouse(db,data.warehouse_id)
        bom=db.get(ManufacturingBOM,data.bom_id)
        if not bom or bom.status!="APPROVED" or bom.product_id!=data.product_id:
            raise ManufacturingError("Work order requires the product's approved BOM")
        if data.plan_item_id:
            line=db.get(ManufacturingProductionPlanItem,data.plan_item_id)
            if not line or line.plan_id!=data.plan_id or line.product_id!=data.product_id or data.quantity>line.planned_quantity:
                raise ManufacturingError("Work order does not match its plan line or exceeds planned quantity")
        snapshot=_json_safe(_bom_detail(db,bom))
        wo=ManufacturingWorkOrder(number=_next(db,ManufacturingWorkOrder,"WO"), **data.model_dump(),
            bom_snapshot=snapshot,created_by=actor_id)
        db.add(wo); db.flush()
        _record(db,actor_id,"WORK_ORDER",wo.id,"CREATE",new={"number":wo.number,"quantity":str(wo.quantity)})
        return _work_order_detail(db,wo)


def release_work_order(db: Session, actor_id: int, wo_id: int) -> dict:
    with _write(db):
        wo=db.get(ManufacturingWorkOrder,wo_id)
        if not wo: raise ManufacturingError("Work order not found")
        if wo.status not in ("APPROVED",): raise ManufacturingError("Only an approved work order can be released")
        lines=[]
        for component in wo.bom_snapshot["components"]:
            if component["is_optional"]: continue
            qty=(_decimal(component["required_quantity"])*(Decimal("1")+_decimal(component["scrap_percent"])/Decimal("100"))*wo.quantity/_decimal(wo.bom_snapshot["batch_quantity"])).quantize(Decimal("0.0001"))
            warehouse_id=component["warehouse_id"] or wo.warehouse_id
            lines.append((component,qty,warehouse_id))
        for component,qty,wid in lines:
            if available_stock(db,component["product_id"],wid)<qty:
                raise ManufacturingError(f"Insufficient stock for {component['sku']}: need {qty}, available {available_stock(db,component['product_id'],wid)}")
        wo.status="RELEASED"
        for component,qty,wid in lines:
            db.add(ManufacturingWorkOrderMaterial(work_order_id=wo.id,product_id=component["product_id"],warehouse_id=wid,
                required_quantity=qty,reserved_quantity=qty,unit_cost_snapshot=_decimal(component["unit_cost"])))
        for op in wo.bom_snapshot["operations"]:
            db.add(ManufacturingJobCard(number=_next(db,ManufacturingJobCard,"JC"),work_order_id=wo.id,
                sequence=op["sequence"],operation=op["name"],workstation_id=op["workstation_id"],
                expected_minutes=op["expected_minutes"],quantity_to_process=wo.quantity,instructions=op["instructions"]))
        _record(db,actor_id,"WORK_ORDER",wo.id,"RELEASE",old={"status":"APPROVED"},new={"status":"RELEASED"})
        return _work_order_detail(db,wo)


def work_order_action(db: Session, actor_id: int, wo_id: int, action: str) -> dict:
    if action=="release": return release_work_order(db,actor_id,wo_id)
    transitions={"submit":("DRAFT","PENDING_APPROVAL"),"approve":("PENDING_APPROVAL","APPROVED"),
        "reject":("PENDING_APPROVAL","DRAFT"),"hold":(("RELEASED","IN_PROGRESS"),"ON_HOLD"),
        "resume":("ON_HOLD","RELEASED"),"cancel":(("DRAFT","PENDING_APPROVAL","APPROVED","ON_HOLD"),"CANCELLED")}
    with _write(db):
        wo=db.get(ManufacturingWorkOrder,wo_id)
        if not wo: raise ManufacturingError("Work order not found")
        old,target=transitions[action]
        if wo.status not in (old if isinstance(old,tuple) else (old,)): raise ManufacturingError(f"Cannot {action} a work order in {wo.status} status")
        if action=="cancel" and db.query(ManufacturingWorkOrderMaterial).filter(ManufacturingWorkOrderMaterial.work_order_id==wo.id,ManufacturingWorkOrderMaterial.issued_quantity>ManufacturingWorkOrderMaterial.consumed_quantity+ManufacturingWorkOrderMaterial.returned_quantity).count():
            raise ManufacturingError("Return all issued materials before cancelling")
        wo.status=target
        if action=="approve": wo.approved_by=actor_id
        _record(db,actor_id,"WORK_ORDER",wo.id,action.upper(),old={"status":old},new={"status":target})
        return _work_order_detail(db,wo)


def job_card_action(db: Session, actor_id: int, card_id: int, action: str, payload=None) -> dict:
    with _write(db):
        card=db.get(ManufacturingJobCard,card_id)
        if not card: raise ManufacturingError("Job card not found")
        wo=db.get(ManufacturingWorkOrder,card.work_order_id)
        if action=="assign":
            if card.status not in ("PENDING","ASSIGNED"): raise ManufacturingError("Only pending job cards can be assigned")
            for k,v in payload.model_dump(exclude_unset=True).items(): setattr(card,k,v)
            card.status="ASSIGNED"
        elif action=="start":
            if card.status not in ("PENDING","ASSIGNED","PAUSED"): raise ManufacturingError("Job card cannot be started from its current status")
            previous=db.query(ManufacturingJobCard).filter(ManufacturingJobCard.work_order_id==wo.id,ManufacturingJobCard.sequence<card.sequence,ManufacturingJobCard.status!="COMPLETED").first()
            if previous: raise ManufacturingError("Complete the preceding operation before starting this card")
            if card.workstation_id:
                station=db.get(ManufacturingWorkstation,card.workstation_id)
                if not station or station.status!="ACTIVE": raise ManufacturingError("Workstation is not active")
                downtime=db.query(ManufacturingDowntime).filter_by(workstation_id=station.id,ended_at=None).first()
                active=db.query(ManufacturingJobCard).filter(ManufacturingJobCard.workstation_id==station.id,ManufacturingJobCard.status=="IN_PROGRESS",ManufacturingJobCard.id!=card.id).first()
                if downtime or active: raise ManufacturingError("Workstation is down or assigned to another active job")
            now=datetime.utcnow(); card.status="IN_PROGRESS"; card.actual_start=card.actual_start or now
            wo.status="IN_PROGRESS"
            db.add(ManufacturingJobTimeLog(job_card_id=card.id,employee_id=actor_id,started_at=now))
        elif action=="pause":
            if card.status!="IN_PROGRESS": raise ManufacturingError("Only active job cards can be paused")
            card.status="PAUSED"; card.actual_end=datetime.utcnow()
            log=db.query(ManufacturingJobTimeLog).filter_by(job_card_id=card.id,ended_at=None).order_by(ManufacturingJobTimeLog.started_at.desc()).first()
            if log: log.ended_at=card.actual_end
        elif action=="complete":
            if card.status!="IN_PROGRESS": raise ManufacturingError("Only active job cards can be completed")
            output=payload
            if output.completed_quantity+output.rejected_quantity>card.quantity_to_process: raise ManufacturingError("Reported output exceeds job card quantity")
            card.completed_quantity=output.completed_quantity; card.rejected_quantity=output.rejected_quantity
            card.actual_end=datetime.utcnow(); card.status="COMPLETED"
            log=db.query(ManufacturingJobTimeLog).filter_by(job_card_id=card.id,ended_at=None).order_by(ManufacturingJobTimeLog.started_at.desc()).first()
            if log: log.ended_at=card.actual_end; log.notes=output.notes
            all_cards=db.query(ManufacturingJobCard).filter_by(work_order_id=wo.id).all()
            if all(c.status=="COMPLETED" for c in all_cards):
                wo.produced_quantity=min(wo.quantity,sum((c.completed_quantity+c.rejected_quantity for c in all_cards),Decimal("0")))
                wo.rejected_quantity=sum((c.rejected_quantity for c in all_cards),Decimal("0"))
                wo.status="COMPLETED"; wo.actual_completion=datetime.utcnow(); wo.quality_status="PENDING"
            else: wo.status="IN_PROGRESS"
        _record(db,actor_id,"JOB_CARD",card.id,action.upper(),new={"status":card.status})
        return _work_order_detail(db,wo)


def inspect_quality(db: Session, actor_id: int, wo_id: int, data) -> dict:
    with _write(db):
        wo=db.get(ManufacturingWorkOrder,wo_id)
        if not wo or wo.status!="COMPLETED": raise ManufacturingError("Complete production before quality inspection")
        if data.accepted_quantity+data.rejected_quantity>wo.produced_quantity: raise ManufacturingError("Inspected quantity exceeds reported production")
        if data.result=="PASS" and data.rejected_quantity: raise ManufacturingError("A passing inspection cannot include rejected units")
        row=ManufacturingQualityInspection(number=_next(db,ManufacturingQualityInspection,"QI"),work_order_id=wo.id,
            result=data.result,accepted_quantity=data.accepted_quantity,rejected_quantity=data.rejected_quantity,notes=data.notes,inspected_by=actor_id)
        db.add(row); wo.accepted_quantity=data.accepted_quantity; wo.rejected_quantity=data.rejected_quantity
        wo.quality_status=data.result
        _record(db,actor_id,"WORK_ORDER",wo.id,"QUALITY_INSPECTION",new={"result":data.result,"accepted":str(data.accepted_quantity)})
        return _work_order_detail(db,wo)


def receive_finished(db: Session, actor_id: int, wo_id: int, quantity: Decimal, notes: str | None=None) -> dict:
    with _write(db):
        wo=db.get(ManufacturingWorkOrder,wo_id)
        if not wo or wo.quality_status!="PASS": raise ManufacturingError("Finished goods require a passed quality inspection")
        if quantity<=0 or quantity>wo.accepted_quantity-wo.received_quantity: raise ManufacturingError("Receipt must be within accepted quantity remaining")
        wo.received_quantity+=quantity
        cost=Decimal("0")
        for m in db.query(ManufacturingWorkOrderMaterial).filter_by(work_order_id=wo.id): cost+=m.consumed_quantity*m.unit_cost_snapshot
        db.add(ManufacturingStockMovement(product_id=wo.product_id,warehouse_id=wo.warehouse_id,movement_type="FINISHED_GOODS",
            quantity_delta=quantity,unit_cost=cost/wo.quantity,reference_type="WORK_ORDER",reference_id=wo.id,notes=notes,created_by=actor_id))
        _record(db,actor_id,"WORK_ORDER",wo.id,"FINISHED_GOODS_RECEIPT",new={"quantity":str(quantity)},remarks=notes)
        return _work_order_detail(db,wo)


def create_workstation(db: Session, actor_id: int, data) -> dict:
    with _write(db):
        if db.query(ManufacturingWorkstation).filter_by(code=data.code).first(): raise ManufacturingError("Workstation code already exists")
        row=ManufacturingWorkstation(**data.model_dump(),created_by=actor_id)
        db.add(row); db.flush(); _record(db,actor_id,"WORKSTATION",row.id,"CREATE",new={"code":row.code})
        return {"id":row.id,"code":row.code,"name":row.name,"location":row.location,"capacity_per_hour":row.capacity_per_hour,
            "hourly_cost":row.hourly_cost,"status":row.status,"maintenance_due":row.maintenance_due}


def dashboard(db: Session) -> dict:
    active_orders=db.query(ManufacturingWorkOrder).filter(ManufacturingWorkOrder.status.in_(("RELEASED","IN_PROGRESS","ON_HOLD","PARTIALLY_COMPLETED"))).all()
    products=db.query(ManufacturingProduct).filter_by(is_active=True).all(); warehouses=db.query(ManufacturingWarehouse).filter_by(is_active=True).all()
    inventory=[{"product_id":p.id,"sku":p.sku,"name":p.name,"warehouse_id":w.id,"warehouse":w.name,
        "on_hand":stock_balance(db,p.id,w.id),"reserved":reserved_balance(db,p.id,w.id),"available":available_stock(db,p.id,w.id)} for p in products for w in warehouses if stock_balance(db,p.id,w.id)!=0]
    return {"active_work_orders":len(active_orders),"open_work_orders":db.query(ManufacturingWorkOrder).filter(ManufacturingWorkOrder.status.in_(("DRAFT","PENDING_APPROVAL","APPROVED"))).count(),
        "pending_plans":db.query(ManufacturingProductionPlan).filter(ManufacturingProductionPlan.status=="PENDING_APPROVAL").count(),
        "pending_quality":db.query(ManufacturingWorkOrder).filter(ManufacturingWorkOrder.status=="COMPLETED",ManufacturingWorkOrder.quality_status=="PENDING").count(),
        "workstation_count":db.query(ManufacturingWorkstation).filter_by(status="ACTIVE").count(),"inventory":inventory,
        "work_orders":[_work_order_detail(db,w) for w in active_orders[:20]],
        "shortages":[r for r in inventory if r["available"]<=0]}


def material_action(db: Session, actor_id: int, wo_id: int, data, action: str) -> dict:
    with _write(db):
        wo=db.get(ManufacturingWorkOrder,wo_id)
        if not wo or wo.status not in ("RELEASED","IN_PROGRESS","ON_HOLD"): raise ManufacturingError("Work order is not open for material transactions")
        for requested in data.lines:
            line=db.get(ManufacturingWorkOrderMaterial,requested.material_id)
            if not line or line.work_order_id!=wo.id: raise ManufacturingError("Material line does not belong to this work order")
            if action=="issue":
                if requested.quantity>line.reserved_quantity: raise ManufacturingError("Issue quantity exceeds reserved quantity")
                if stock_balance(db,line.product_id,line.warehouse_id)<requested.quantity: raise ManufacturingError("Physical stock is insufficient")
                line.reserved_quantity-=requested.quantity; line.issued_quantity+=requested.quantity
                db.add(ManufacturingStockMovement(product_id=line.product_id,warehouse_id=line.warehouse_id,movement_type="ISSUE",quantity_delta=-requested.quantity,
                    unit_cost=line.unit_cost_snapshot,reference_type="WORK_ORDER",reference_id=wo.id,notes=data.notes,created_by=actor_id))
            elif action=="return":
                unreturned=line.issued_quantity-line.consumed_quantity-line.returned_quantity
                if requested.quantity>unreturned: raise ManufacturingError("Return quantity exceeds unconsumed issued material")
                line.returned_quantity+=requested.quantity
                db.add(ManufacturingStockMovement(product_id=line.product_id,warehouse_id=line.warehouse_id,movement_type="RETURN",quantity_delta=requested.quantity,
                    unit_cost=line.unit_cost_snapshot,reference_type="WORK_ORDER",reference_id=wo.id,notes=data.notes,created_by=actor_id))
        if action=="consume":
            total_scrap=getattr(data,"scrap_quantity",Decimal("0"))
            if total_scrap and len(data.lines)!=1: raise ManufacturingError("Record scrap against one material line at a time")
            for requested in data.lines:
                line=db.get(ManufacturingWorkOrderMaterial,requested.material_id)
                if requested.quantity>line.issued_quantity-line.consumed_quantity-line.returned_quantity: raise ManufacturingError("Consumption exceeds unreturned issue")
                line.consumed_quantity+=requested.quantity; line.scrap_quantity+=total_scrap
            wo.status="IN_PROGRESS"
        _record(db,actor_id,"WORK_ORDER",wo.id,action.upper(),new={"materials":[r.material_id for r in data.lines]},remarks=data.notes)
        return _work_order_detail(db,wo)

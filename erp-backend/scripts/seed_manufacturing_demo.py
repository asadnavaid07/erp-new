"""Add an idempotent, clearly labelled manufacturing demo dataset to the local ERP DB.

Run from erp-backend with: .venv/Scripts/python.exe scripts/seed_manufacturing_demo.py
This command adds demo records only; it does not reset or delete existing data.
"""
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import SessionLocal
from app.models.manufacturing import ManufacturingBOM, ManufacturingProduct, ManufacturingProductionPlan, ManufacturingStockMovement, ManufacturingWarehouse, ManufacturingWorkOrder, ManufacturingWorkstation
from app.models.security import User
from app.schemas.manufacturing import BOMComponentInput, BOMCreate, BOMOperationInput, JobCardAssign, JobOutputInput, MaterialActionInput, MaterialQuantityInput, ProductCreate, ProductionPlanCreate, PlanItemInput, QualityInspectionCreate, StockReceiptCreate, WarehouseCreate, WorkOrderCreate, WorkstationCreate
from app.services import manufacturing as mfg

MARKER = "DEMO SEED"


def get_or_create_product(db, actor_id, sku, **values):
    row = db.query(ManufacturingProduct).filter_by(sku=sku).one_or_none()
    return row or mfg.create_product(db, actor_id, ProductCreate(sku=sku, **values))


def get_or_create_warehouse(db, actor_id, code, name, location):
    row = db.query(ManufacturingWarehouse).filter_by(code=code).one_or_none()
    return row or mfg.create_warehouse(db, actor_id, WarehouseCreate(code=code, name=name, location=location))


def get_or_create_station(db, actor_id, code, name, location, capacity, cost):
    row = db.query(ManufacturingWorkstation).filter_by(code=code).one_or_none()
    if row is None:
        mfg.create_workstation(db, actor_id, WorkstationCreate(code=code, name=name, location=location,
            capacity_per_hour=Decimal(capacity), hourly_cost=Decimal(cost)))
        row = db.query(ManufacturingWorkstation).filter_by(code=code).one()
    return row


def ensure_receipt(db, actor_id, product, warehouse, quantity, unit_cost, tag):
    note = f"{MARKER}: opening stock · {tag}"
    exists = db.query(ManufacturingStockMovement).filter_by(product_id=product.id, warehouse_id=warehouse.id,
        movement_type="RECEIPT", notes=note).first()
    if not exists:
        mfg.receive_stock(db, actor_id, product_id=product.id, warehouse_id=warehouse.id,
            quantity=Decimal(quantity), unit_cost=Decimal(unit_cost), notes=note)


def ensure_bom(db, actor_id, product, components, operations, batch=Decimal("1")):
    bom = db.query(ManufacturingBOM).filter_by(product_id=product.id).filter(ManufacturingBOM.notes.like(f"{MARKER}%")).order_by(ManufacturingBOM.version.desc()).first()
    if bom:
        return mfg._bom_detail(db, bom)
    return mfg.create_bom(db, actor_id, BOMCreate(product_id=product.id, batch_quantity=batch,
        effective_from=date.today(), notes=f"{MARKER}: representative recipe for local training and UI validation",
        components=components, operations=operations))


def run_demo_seed():
    with SessionLocal() as db:
        actor = db.query(User).filter_by(username="head.mfg", is_active=True).one_or_none()
        if actor is None:
            actor = db.query(User).filter(User.is_active.is_(True)).order_by(User.id).first()
        if actor is None:
            raise RuntimeError("Create an active ERP user before adding manufacturing demo data")
        actor_id = actor.id

        raw_store = get_or_create_warehouse(db, actor_id, "DEMO-RAW", "Raw Materials Store", "Demo · Raw material receiving")
        wip_store = get_or_create_warehouse(db, actor_id, "DEMO-WIP", "Production WIP Store", "Demo · Production floor")
        finished_store = get_or_create_warehouse(db, actor_id, "DEMO-FG", "Finished Goods Store", "Demo · Finished goods")

        cotton = get_or_create_product(db, actor_id, "DEMO-YARN-01", name="Combed cotton yarn, 30s", stock_uom="kg", standard_cost=Decimal("8.50"))
        dye = get_or_create_product(db, actor_id, "DEMO-DYE-01", name="Reactive blue dye", stock_uom="kg", standard_cost=Decimal("22.00"))
        chemicals = get_or_create_product(db, actor_id, "DEMO-CHEM-01", name="Textile finishing chemical", stock_uom="litre", standard_cost=Decimal("6.25"))
        greige = get_or_create_product(db, actor_id, "DEMO-FAB-GREIGE", name="Greige fabric, 180 GSM", stock_uom="metre", standard_cost=Decimal("15.00"), is_manufactured=True)
        dyed = get_or_create_product(db, actor_id, "DEMO-FAB-BLUE", name="Dyed blue fabric, 180 GSM", stock_uom="metre", standard_cost=Decimal("22.50"), is_manufactured=True)

        loom = get_or_create_station(db, actor_id, "DEMO-LOOM-01", "Sample loom 01", "Demo · Weaving", "30", "18.00")
        dye_line = get_or_create_station(db, actor_id, "DEMO-DYE-01", "Sample dye line 01", "Demo · Dyeing", "20", "24.00")
        finishing = get_or_create_station(db, actor_id, "DEMO-FIN-01", "Sample finishing line 01", "Demo · Finishing", "25", "20.00")

        for product, warehouse, quantity, cost, tag in [
            (cotton, raw_store, "5000", "8.50", "cotton yarn"),
            (dye, raw_store, "800", "22.00", "reactive dye"),
            (chemicals, raw_store, "1000", "6.25", "finishing chemical"),
            (greige, wip_store, "1200", "15.00", "greige fabric WIP"),
        ]:
            ensure_receipt(db, actor_id, product, warehouse, quantity, cost, tag)

        greige_bom = ensure_bom(db, actor_id, greige,
            [BOMComponentInput(product_id=cotton.id, warehouse_id=raw_store.id, required_quantity=Decimal("1.05"), scrap_percent=Decimal("2.0"))],
            [BOMOperationInput(name="Weaving", workstation_id=loom.id, expected_minutes=2, labor_rate_per_hour=Decimal("5.00")),
             BOMOperationInput(name="Fabric inspection", workstation_id=finishing.id, expected_minutes=1, labor_rate_per_hour=Decimal("4.00"))])
        if greige_bom["status"] == "DRAFT":
            greige_bom = mfg.approve_bom(db, actor_id, greige_bom["id"])

        dyed_bom = ensure_bom(db, actor_id, dyed,
            [BOMComponentInput(product_id=greige.id, warehouse_id=wip_store.id, required_quantity=Decimal("1.00"), scrap_percent=Decimal("1.0")),
             BOMComponentInput(product_id=dye.id, warehouse_id=raw_store.id, required_quantity=Decimal("0.08"), scrap_percent=Decimal("1.0")),
             BOMComponentInput(product_id=chemicals.id, warehouse_id=raw_store.id, required_quantity=Decimal("0.02"), is_optional=True)],
            [BOMOperationInput(name="Dye preparation", workstation_id=dye_line.id, expected_minutes=3, labor_rate_per_hour=Decimal("6.00")),
             BOMOperationInput(name="Dye and rinse", workstation_id=dye_line.id, expected_minutes=8, labor_rate_per_hour=Decimal("7.00"), overhead_per_hour=Decimal("2.00")),
             BOMOperationInput(name="Final finishing", workstation_id=finishing.id, expected_minutes=4, labor_rate_per_hour=Decimal("5.00"))])
        if dyed_bom["status"] == "DRAFT":
            dyed_bom = mfg.approve_bom(db, actor_id, dyed_bom["id"])

        today = date.today()
        plan = db.query(ManufacturingProductionPlan).filter_by(name=f"{MARKER}: November textile run").one_or_none()
        if plan is None:
            plan = mfg.create_plan(db, actor_id, ProductionPlanCreate(name=f"{MARKER}: November textile run",
                warehouse_id=wip_store.id, start_date=today, end_date=today + timedelta(days=30), priority="HIGH",
                notes=f"{MARKER}: sample plan; quantities are illustrative and not a company forecast",
                items=[PlanItemInput(product_id=greige.id, bom_id=greige_bom["id"], required_quantity=Decimal("200"), planned_quantity=Decimal("200"), target_date=today + timedelta(days=10)),
                       PlanItemInput(product_id=dyed.id, bom_id=dyed_bom["id"], required_quantity=Decimal("150"), planned_quantity=Decimal("150"), target_date=today + timedelta(days=20))]))
            mfg.plan_action(db, actor_id, plan["id"], "submit")
            mfg.plan_action(db, actor_id, plan["id"], "approve")
            mfg.generate_plan_work_orders(db, actor_id, plan["id"])
        plan = db.query(ManufacturingProductionPlan).filter_by(name=f"{MARKER}: November textile run").one()

        orders = db.query(ManufacturingWorkOrder).filter_by(plan_id=plan.id).order_by(ManufacturingWorkOrder.id).all()
        # Release the greige order and run it through QC and receipt to provide a
        # completed example; leave the dyed-fabric order live on the shop floor.
        for order in orders:
            current = db.get(ManufacturingWorkOrder, order.id)
            if current.status == "DRAFT":
                result = mfg.work_order_action(db, actor_id, order.id, "submit")
                current_status = result["status"]
            else:
                current_status = current.status
            if current_status == "PENDING_APPROVAL":
                result = mfg.work_order_action(db, actor_id, order.id, "approve")
                current_status = result["status"]
            if current_status == "APPROVED":
                mfg.work_order_action(db, actor_id, order.id, "release")
        first = db.query(ManufacturingWorkOrder).filter_by(plan_id=plan.id).order_by(ManufacturingWorkOrder.id).first()
        if first and first.status == "RELEASED":
            detail = mfg._work_order_detail(db, first)
            for material in detail["materials"]:
                mfg.material_action(db, actor_id, first.id, MaterialActionInput(lines=[MaterialQuantityInput(material_id=material["id"], quantity=material["reserved_quantity"])], notes=f"{MARKER}: issue for sample production"), "issue")
            detail = mfg._work_order_detail(db, first)
            for material in detail["materials"]:
                mfg.material_action(db, actor_id, first.id, MaterialActionInput(lines=[MaterialQuantityInput(material_id=material["id"], quantity=material["issued_quantity"])], notes=f"{MARKER}: sample consumption posting"), "consume")
            for card in mfg._work_order_detail(db, first)["job_cards"]:
                mfg.job_card_action(db, actor_id, card["id"], "assign", JobCardAssign(assigned_operator_id=actor_id))
                mfg.job_card_action(db, actor_id, card["id"], "start")
                mfg.job_card_action(db, actor_id, card["id"], "complete", JobOutputInput(completed_quantity=first.quantity, notes=f"{MARKER}: completed sample operation"))
            mfg.inspect_quality(db, actor_id, first.id, QualityInspectionCreate(result="PASS", accepted_quantity=first.quantity, rejected_quantity=Decimal("0"), notes=f"{MARKER}: sample QC pass"))
            mfg.receive_finished(db, actor_id, first.id, first.quantity, f"{MARKER}: finished goods receipt")

        print("Manufacturing demo data ready (idempotent):")
        print(f"  products={db.query(ManufacturingProduct).filter(ManufacturingProduct.sku.like('DEMO-%')).count()}")
        print(f"  warehouses={db.query(ManufacturingWarehouse).filter(ManufacturingWarehouse.code.like('DEMO-%')).count()}")
        print(f"  workstations={db.query(ManufacturingWorkstation).filter(ManufacturingWorkstation.code.like('DEMO-%')).count()}")
        print(f"  approved_demo_boms={db.query(ManufacturingBOM).filter(ManufacturingBOM.notes.like(f'{MARKER}%'), ManufacturingBOM.status=='APPROVED').count()}")
        print(f"  demo_plans={db.query(ManufacturingProductionPlan).filter(ManufacturingProductionPlan.name.like(f'{MARKER}%')).count()}")
        print(f"  demo_work_orders={db.query(ManufacturingWorkOrder).filter(ManufacturingWorkOrder.plan_id==plan.id).count()}")


if __name__ == "__main__":
    run_demo_seed()

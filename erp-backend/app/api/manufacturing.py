from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.manufacturing import (
    ManufacturingBOM, ManufacturingBOMComponent, ManufacturingJobCard, ManufacturingProduct,
    ManufacturingDowntime, ManufacturingMaintenance, ManufacturingProductionPlan, ManufacturingProductionPlanItem, ManufacturingStockMovement,
    ManufacturingWarehouse, ManufacturingWorkOrder, ManufacturingWorkstation,
)
from app.models.security import User
from app.schemas.manufacturing import (
    BOMCreate, BOMUpdate, ConsumeMaterialInput, DowntimeCreate, JobCardAssign, JobOutputInput,
    MaintenanceComplete, MaintenanceCreate, MaterialActionInput, ProductionPlanCreate,
    ProductCreate, QualityInspectionCreate, StockReceiptCreate, WarehouseCreate,
    WorkOrderCreate, WorkstationCreate,
)
from app.security import require_roles
from app.services import manufacturing as service

router = APIRouter(prefix="/api/manufacturing", tags=["Manufacturing"])
READ = require_roles("CEO", "ADMIN", "MANUFACTURING_HEAD", "MANUFACTURING_EMPLOYEE")
WRITE = require_roles("CEO", "ADMIN", "MANUFACTURING_HEAD", "MANUFACTURING_EMPLOYEE")
APPROVE = require_roles("CEO", "ADMIN", "MANUFACTURING_HEAD")


def call(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except service.ManufacturingError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/dashboard")
def get_dashboard(db: Session = Depends(get_db), _user: User = Depends(READ)):
    return service.dashboard(db)


@router.get("/products")
def products(db: Session = Depends(get_db), _user: User = Depends(READ)):
    rows=db.query(ManufacturingProduct).filter_by(is_active=True).order_by(ManufacturingProduct.is_manufactured,ManufacturingProduct.sku).all()
    return [{"id":p.id,"sku":p.sku,"name":p.name,"description":p.description,"stock_uom":p.stock_uom,
        "standard_cost":p.standard_cost,"is_manufactured":p.is_manufactured,"is_active":p.is_active} for p in rows]


@router.post("/products", status_code=201)
def add_product(data: ProductCreate, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    return call(service.create_product,db,user.id,data)


@router.get("/warehouses")
def warehouses(db: Session = Depends(get_db), _user: User = Depends(READ)):
    return [{"id":w.id,"code":w.code,"name":w.name,"location":w.location,"is_active":w.is_active}
        for w in db.query(ManufacturingWarehouse).filter_by(is_active=True).order_by(ManufacturingWarehouse.code).all()]


@router.post("/warehouses", status_code=201)
def add_warehouse(data: WarehouseCreate, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    return call(service.create_warehouse,db,user.id,data)


@router.post("/stock/receipts", status_code=201)
def receive_stock(data: StockReceiptCreate, db: Session = Depends(get_db), user: User = Depends(APPROVE)):
    return call(service.receive_stock,db,user.id,product_id=data.product_id,warehouse_id=data.warehouse_id,
        quantity=data.quantity,unit_cost=data.unit_cost,notes=data.notes)


@router.get("/stock")
def stock(db: Session = Depends(get_db), _user: User = Depends(READ)):
    return service.dashboard(db)["inventory"]


@router.get("/boms")
def boms(db: Session = Depends(get_db), _user: User = Depends(READ)):
    return [service._bom_detail(db,b) for b in db.query(ManufacturingBOM).order_by(ManufacturingBOM.created_at.desc()).all()]


@router.post("/boms", status_code=201)
def add_bom(data: BOMCreate, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    return call(service.create_bom,db,user.id,data)


@router.put("/boms/{bom_id}")
def edit_bom(bom_id: int, data: BOMUpdate, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    return call(service.update_bom,db,user.id,bom_id,data)


@router.post("/boms/{bom_id}/approve")
def approve_bom(bom_id: int, db: Session = Depends(get_db), user: User = Depends(APPROVE)):
    return call(service.approve_bom,db,user.id,bom_id)


@router.post("/boms/{bom_id}/duplicate", status_code=201)
def duplicate_bom(bom_id: int, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    return call(service.duplicate_bom,db,user.id,bom_id)


@router.get("/production-plans")
def plans(db: Session = Depends(get_db), _user: User = Depends(READ)):
    return [service._plan_detail(db,p) for p in db.query(ManufacturingProductionPlan).order_by(ManufacturingProductionPlan.created_at.desc()).all()]


@router.post("/production-plans", status_code=201)
def add_plan(data: ProductionPlanCreate, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    return call(service.create_plan,db,user.id,data)


@router.post("/production-plans/{plan_id}/{action}")
def plan_transition(plan_id: int, action: str, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    if action not in {"submit","approve","reject","release","hold","resume","cancel"}: raise HTTPException(404,"Unknown production plan action")
    if action!="submit" and not {r.name for r in user.roles}.intersection({"CEO","ADMIN","MANUFACTURING_HEAD"}): raise HTTPException(403,"Only a manufacturing head can approve or transition this plan")
    return call(service.plan_action,db,user.id,plan_id,action)


@router.post("/production-plans/{plan_id}/generate-work-orders")
def generate_work_orders(plan_id:int,db:Session=Depends(get_db),user:User=Depends(APPROVE)):
    return call(service.generate_plan_work_orders,db,user.id,plan_id)


@router.get("/production-plans/{plan_id}/mrp")
def plan_mrp(plan_id: int, db: Session = Depends(get_db), _user: User = Depends(READ)):
    plan=db.get(ManufacturingProductionPlan,plan_id)
    if not plan: raise HTTPException(404,"Production plan not found")
    requirements={}
    for line in db.query(ManufacturingProductionPlanItem).filter_by(plan_id=plan_id):
        bom=db.get(ManufacturingBOM,line.bom_id)
        for c in db.query(ManufacturingBOMComponent).filter_by(bom_id=bom.id):
            key=(c.product_id,c.warehouse_id or plan.warehouse_id)
            req=c.required_quantity*(1+c.scrap_percent/100)*line.planned_quantity/bom.batch_quantity
            requirements[key]=requirements.get(key,Decimal("0"))+req
    result=[]
    for (product_id,warehouse_id),qty in requirements.items():
        product=db.get(ManufacturingProduct,product_id); available=service.available_stock(db,product_id,warehouse_id)
        result.append({"product_id":product_id,"sku":product.sku,"product_name":product.name,"warehouse_id":warehouse_id,
            "required_quantity":qty,"available_quantity":available,"shortage_quantity":max(Decimal("0"),qty-available),"suggested_order_quantity":max(Decimal("0"),qty-available)})
    return {"plan_id":plan_id,"requirements":result}


@router.get("/work-orders")
def work_orders(db: Session = Depends(get_db), _user: User = Depends(READ)):
    return [service._work_order_detail(db,w) for w in db.query(ManufacturingWorkOrder).order_by(ManufacturingWorkOrder.created_at.desc()).all()]


@router.post("/work-orders", status_code=201)
def add_work_order(data: WorkOrderCreate, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    return call(service.create_work_order,db,user.id,data)


@router.post("/work-orders/{wo_id}/{action}")
def work_order_transition(wo_id: int, action: str, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    if action not in {"submit","approve","reject","release","hold","resume","cancel"}: raise HTTPException(404,"Unknown work order action")
    if action!="submit" and not {r.name for r in user.roles}.intersection({"CEO","ADMIN","MANUFACTURING_HEAD"}): raise HTTPException(403,"Only a manufacturing head can approve or transition this work order")
    return call(service.work_order_action,db,user.id,wo_id,action)


@router.post("/work-orders/{wo_id}/materials/{action}")
def material_transition(wo_id: int, action: str, data: MaterialActionInput, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    if action not in {"issue","return"}: raise HTTPException(404,"Unknown material action")
    return call(service.material_action,db,user.id,wo_id,data,action)


@router.post("/work-orders/{wo_id}/materials/consume")
def consume_material(wo_id: int, data: ConsumeMaterialInput, db: Session = Depends(get_db), user: User = Depends(WRITE)):
    return call(service.material_action,db,user.id,wo_id,data,"consume")


@router.post("/work-orders/{wo_id}/quality-inspections")
def inspect(wo_id: int, data: QualityInspectionCreate, db: Session = Depends(get_db), user: User = Depends(APPROVE)):
    return call(service.inspect_quality,db,user.id,wo_id,data)


@router.post("/work-orders/{wo_id}/finished-goods")
def receive_finished(wo_id: int, quantity: Decimal=Query(gt=0), notes: str|None=None, db: Session=Depends(get_db), user: User=Depends(APPROVE)):
    return call(service.receive_finished,db,user.id,wo_id,quantity,notes)


@router.get("/job-cards")
def job_cards(db: Session = Depends(get_db), _user: User = Depends(READ)):
    return [{"id":c.id,"number":c.number,"work_order_id":c.work_order_id,"work_order_number":db.get(ManufacturingWorkOrder,c.work_order_id).number,
        "sequence":c.sequence,"operation":c.operation,"workstation_id":c.workstation_id,"assigned_operator_id":c.assigned_operator_id,
        "planned_start":c.planned_start,"planned_end":c.planned_end,"actual_start":c.actual_start,"actual_end":c.actual_end,
        "expected_minutes":c.expected_minutes,"quantity_to_process":c.quantity_to_process,"completed_quantity":c.completed_quantity,
        "rejected_quantity":c.rejected_quantity,"status":c.status,"instructions":c.instructions}
        for c in db.query(ManufacturingJobCard).order_by(ManufacturingJobCard.work_order_id,ManufacturingJobCard.sequence).all()]


@router.post("/job-cards/{card_id}/{action}")
def job_card_transition(card_id: int, action: str, data: JobCardAssign|JobOutputInput|None=None, db: Session=Depends(get_db), user: User=Depends(WRITE)):
    if action not in {"assign","start","pause","complete"}: raise HTTPException(404,"Unknown job card action")
    expected=JobCardAssign if action=="assign" else JobOutputInput if action=="complete" else type(None)
    if expected is not type(None) and not isinstance(data,expected): raise HTTPException(422,detail=f"{action} payload is required")
    return call(service.job_card_action,db,user.id,card_id,action,data)


@router.get("/shop-floor")
def shop_floor(db: Session=Depends(get_db), _user: User=Depends(READ)):
    statuses=("PENDING","ASSIGNED","IN_PROGRESS","PAUSED")
    cards=[c for c in db.query(ManufacturingJobCard).filter(ManufacturingJobCard.status.in_(statuses)).order_by(ManufacturingJobCard.planned_start).all()]
    stations=db.query(ManufacturingWorkstation).order_by(ManufacturingWorkstation.code).all()
    return {"job_cards":[{"id":c.id,"number":c.number,"work_order_id":c.work_order_id,"work_order_number":db.get(ManufacturingWorkOrder,c.work_order_id).number,
        "operation":c.operation,"workstation_id":c.workstation_id,"assigned_operator_id":c.assigned_operator_id,"status":c.status,
        "quantity_to_process":c.quantity_to_process,"completed_quantity":c.completed_quantity,"planned_start":c.planned_start} for c in cards],
        "workstations":[{"id":s.id,"code":s.code,"name":s.name,"status":s.status,"location":s.location} for s in stations]}


@router.get("/workstations")
def workstations(db: Session=Depends(get_db), _user: User=Depends(READ)):
    return [{"id":s.id,"code":s.code,"name":s.name,"location":s.location,"capacity_per_hour":s.capacity_per_hour,
        "hourly_cost":s.hourly_cost,"status":s.status,"maintenance_due":s.maintenance_due} for s in db.query(ManufacturingWorkstation).order_by(ManufacturingWorkstation.code).all()]


@router.post("/workstations",status_code=201)
def add_workstation(data:WorkstationCreate,db:Session=Depends(get_db),user:User=Depends(APPROVE)):
    return call(service.create_workstation,db,user.id,data)


@router.post("/workstations/{station_id}/downtime",status_code=201)
def report_downtime(station_id:int,data:DowntimeCreate,db:Session=Depends(get_db),user:User=Depends(WRITE)):
    try:
        with service._write(db):
            station=db.get(ManufacturingWorkstation,station_id)
            if not station: raise service.ManufacturingError("Workstation not found")
            if db.query(ManufacturingDowntime).filter_by(workstation_id=station.id,ended_at=None).first(): raise service.ManufacturingError("An open downtime report already exists")
            row=ManufacturingDowntime(workstation_id=station.id,reported_by=user.id,**data.model_dump())
            db.add(row);station.status="MAINTENANCE";db.flush()
            service._record(db,user.id,"WORKSTATION",station.id,"DOWNTIME_REPORTED",new={"downtime_id":row.id,"reason":row.reason})
            return {"id":row.id,"workstation_id":station.id,"started_at":row.started_at,"ended_at":row.ended_at,"reason":row.reason}
    except service.ManufacturingError as exc: raise HTTPException(409,str(exc)) from exc


@router.post("/workstations/{station_id}/downtime/close")
def close_downtime(station_id:int,db:Session=Depends(get_db),user:User=Depends(APPROVE)):
    try:
        with service._write(db):
            station=db.get(ManufacturingWorkstation,station_id)
            row=db.query(ManufacturingDowntime).filter_by(workstation_id=station_id,ended_at=None).first()
            if not station or not row: raise service.ManufacturingError("Open downtime report not found")
            from datetime import datetime
            row.ended_at=datetime.utcnow();station.status="ACTIVE"
            service._record(db,user.id,"WORKSTATION",station.id,"DOWNTIME_CLOSED",new={"downtime_id":row.id})
            return {"id":row.id,"ended_at":row.ended_at,"status":station.status}
    except service.ManufacturingError as exc: raise HTTPException(409,str(exc)) from exc


@router.post("/workstations/{station_id}/maintenance",status_code=201)
def create_maintenance(station_id:int,data:MaintenanceCreate,db:Session=Depends(get_db),user:User=Depends(APPROVE)):
    try:
        with service._write(db):
            station=db.get(ManufacturingWorkstation,station_id)
            if not station: raise service.ManufacturingError("Workstation not found")
            row=ManufacturingMaintenance(workstation_id=station.id,created_by=user.id,**data.model_dump())
            db.add(row);service._record(db,user.id,"WORKSTATION",station.id,"MAINTENANCE_SCHEDULED",new={"title":row.title,"due_date":row.due_date.isoformat()})
            return {"id":row.id,"workstation_id":station.id,"title":row.title,"due_date":row.due_date,"notes":row.notes,"completed_at":None}
    except service.ManufacturingError as exc: raise HTTPException(409,str(exc)) from exc


@router.post("/workstations/{station_id}/maintenance/{maintenance_id}/complete")
def complete_maintenance(station_id:int,maintenance_id:int,data:MaintenanceComplete,db:Session=Depends(get_db),user:User=Depends(APPROVE)):
    try:
        with service._write(db):
            row=db.get(ManufacturingMaintenance,maintenance_id)
            if not row or row.workstation_id!=station_id: raise service.ManufacturingError("Maintenance record not found")
            if row.completed_at: raise service.ManufacturingError("Maintenance is already complete")
            from datetime import datetime
            row.completed_at=datetime.utcnow()
            if data.notes: row.notes=(row.notes or "")+"\n"+data.notes
            service._record(db,user.id,"WORKSTATION",station_id,"MAINTENANCE_COMPLETED",new={"maintenance_id":row.id})
            return {"id":row.id,"completed_at":row.completed_at}
    except service.ManufacturingError as exc: raise HTTPException(409,str(exc)) from exc


@router.get("/reports/summary")
def report_summary(db:Session=Depends(get_db),_user:User=Depends(READ)):
    return service.dashboard(db)

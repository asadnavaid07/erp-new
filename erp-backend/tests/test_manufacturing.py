import unittest
from datetime import date
from decimal import Decimal

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from app.database import Base
from app.models.security import User
from app.schemas.manufacturing import BOMCreate, BOMComponentInput, BOMOperationInput, ProductCreate, WarehouseCreate, ProductionPlanCreate, PlanItemInput, WorkOrderCreate, MaterialActionInput, MaterialQuantityInput, JobOutputInput, QualityInspectionCreate
from app.services import manufacturing as mfg


class ManufacturingWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine("sqlite:///:memory:",connect_args={"check_same_thread":False})
        @event.listens_for(self.engine,"connect")
        def foreign_keys(conn,_record): conn.execute("PRAGMA foreign_keys=ON")
        Base.metadata.create_all(self.engine)
        self.db=Session(self.engine,expire_on_commit=False)
        self.user=User(username="mfg-test",email="mfg@test.local",password_hash="test",is_active=True)
        self.db.add(self.user);self.db.commit();self.actor=self.user.id
        self.raw=mfg.create_product(self.db,self.actor,ProductCreate(sku="RAW-01",name="Raw",standard_cost=Decimal("4")))
        self.finished=mfg.create_product(self.db,self.actor,ProductCreate(sku="FG-01",name="Finished",standard_cost=Decimal("10"),is_manufactured=True))
        self.warehouse=mfg.create_warehouse(self.db,self.actor,WarehouseCreate(code="MAIN",name="Main"))
        mfg.receive_stock(self.db,self.actor,product_id=self.raw.id,warehouse_id=self.warehouse.id,quantity=Decimal("100"),unit_cost=Decimal("4"),notes="Verified opening receipt")
        self.bom=mfg.create_bom(self.db,self.actor,BOMCreate(product_id=self.finished.id,batch_quantity=Decimal("1"),effective_from=date.today(),
            components=[BOMComponentInput(product_id=self.raw.id,required_quantity=Decimal("2"))],
            operations=[BOMOperationInput(name="Assembly",expected_minutes=30),
                        BOMOperationInput(name="Final inspection",expected_minutes=10)]))
        self.bom=mfg.approve_bom(self.db,self.actor,self.bom["id"])

    def tearDown(self):
        self.db.close();self.engine.dispose()

    def test_plan_reserve_issue_consume_quality_and_receive_finished_goods(self):
        plan=mfg.create_plan(self.db,self.actor,ProductionPlanCreate(name="June plan",warehouse_id=self.warehouse.id,
            start_date=date.today(),end_date=date.today(),items=[PlanItemInput(product_id=self.finished.id,bom_id=self.bom["id"],
                required_quantity=Decimal("5"),planned_quantity=Decimal("5"),target_date=date.today())]))
        mfg.plan_action(self.db,self.actor,plan["id"],"submit")
        mfg.plan_action(self.db,self.actor,plan["id"],"approve")
        generated=mfg.generate_plan_work_orders(self.db,self.actor,plan["id"])
        order=generated[0]
        mfg.work_order_action(self.db,self.actor,order["id"],"submit")
        mfg.work_order_action(self.db,self.actor,order["id"],"approve")
        order=mfg.work_order_action(self.db,self.actor,order["id"],"release")
        self.assertEqual(order["materials"][0]["reserved_quantity"],Decimal("10.0000"))
        material=order["materials"][0]
        order=mfg.material_action(self.db,self.actor,order["id"],MaterialActionInput(lines=[MaterialQuantityInput(material_id=material["id"],quantity=Decimal("10"))]),"issue")
        order=mfg.material_action(self.db,self.actor,order["id"],MaterialActionInput(lines=[MaterialQuantityInput(material_id=material["id"],quantity=Decimal("10"))]),"consume")
        self.assertEqual(len(order["job_cards"]),2)
        self.assertNotEqual(order["job_cards"][0]["number"],order["job_cards"][1]["number"])
        for card in order["job_cards"]:
            mfg.job_card_action(self.db,self.actor,card["id"],"start")
            order=mfg.job_card_action(self.db,self.actor,card["id"],"complete",JobOutputInput(completed_quantity=Decimal("5")))
        self.assertEqual(order["status"],"COMPLETED")
        order=mfg.inspect_quality(self.db,self.actor,order["id"],QualityInspectionCreate(result="PASS",accepted_quantity=Decimal("5"),rejected_quantity=Decimal("0")))
        mfg.receive_finished(self.db,self.actor,order["id"],Decimal("5"),"Production receipt")
        self.assertEqual(mfg.stock_balance(self.db,self.finished.id,self.warehouse.id),Decimal("5.0000"))

    def test_release_blocks_when_components_are_short(self):
        order=mfg.create_work_order(self.db,self.actor,WorkOrderCreate(product_id=self.finished.id,bom_id=self.bom["id"],
            warehouse_id=self.warehouse.id,quantity=Decimal("100"),planned_start=date.today(),expected_completion=date.today()))
        mfg.work_order_action(self.db,self.actor,order["id"],"submit")
        mfg.work_order_action(self.db,self.actor,order["id"],"approve")
        with self.assertRaises(mfg.ManufacturingError): mfg.work_order_action(self.db,self.actor,order["id"],"release")
        self.assertEqual(mfg.stock_balance(self.db,self.raw.id,self.warehouse.id),Decimal("100.0000"))


if __name__=="__main__": unittest.main()

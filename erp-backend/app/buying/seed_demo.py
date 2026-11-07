"""Explicitly requested, labelled sample data for the local Buying database.

Uses the same validated create/save/approve functions as the UI. All changes
are committed together; an existing batch is returned without changing records.
No account, credential, or non-Buying business data is created or changed.
"""
import argparse
import json
from collections import Counter
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.buying.api import Action, RecordInput, action, create_record, edit, manage
from app.buying.catalog import CATALOG
from app.buying.models import BuyingRecord, BuyingSeedBatch
from app.buying import service as s
from app.models.security import User

BATCH_KEY = "buying-sample-v1"
NOTICE = "FICTIONAL SAMPLE DATA — saved for workflow testing; not a real supplier commitment, delivery, invoice or payment."


class SampleBuilder:
    def __init__(self, db, company, actor, as_of):
        self.db, self.company, self.actor, self.as_of = db, company, actor, as_of
        self.rows = {}

    def day(self, offset):
        return (self.as_of + timedelta(days=offset)).isoformat()

    def create(self, key, kind, title, data=None, items=None):
        if key in self.rows:
            raise ValueError("Duplicate sample key: " + key)
        row = create_record(kind, RecordInput(title="SAMPLE - " + title, data=data or {}, items=items or []),
            company=self.company, actor=self.actor, db=self.db)
        self.rows[key] = row
        return row

    def refresh(self, key):
        self.rows[key] = s.serialize(self.db, s.find(self.db, self.rows[key]["id"], self.company))
        return self.rows[key]

    def act(self, key, name="submit", **kwargs):
        row = self.refresh(key)
        result = action(row["id"], Action(action=name, version=row["version"], **kwargs),
            company=self.company, actor=self.actor, db=self.db)
        if result["id"] == row["id"]:
            self.rows[key] = result
        return result

    def line(self, item_key, qty, source=None, rate=None, warehouse=None):
        item = self.rows[item_key]
        parent = next((l for l in self.rows[source]["items"] if l["item_id"] == item["id"]), None) if source else None
        return dict(item_id=item["id"], qty=str(qty), rate=str(rate if rate is not None else parent["rate"] if parent else item["data"]["default_rate"]),
            warehouse_id=self.rows[warehouse]["id"] if warehouse else parent["warehouse_id"] if parent else None,
            source_line_id=parent["id"] if parent else None,
            discount=parent["discount"] if parent else "0", tax=parent["tax"] if parent else "18",
            description=item["data"].get("description", ""))

    def document(self, key, kind, title, lines, when, due=None, supplier=None, invited=None,
                 bill=None, submit=True, state=None):
        data = dict(date=self.day(when), currency="PKR", remarks=NOTICE)
        allowed = {f["key"] for f in CATALOG[kind]["fields"]}
        if "required_by" in allowed:
            data["required_by"] = self.day(due if due is not None else max(when, 7))
        if "terms" in allowed:
            data["terms"] = "SAMPLE ONLY. Net 30 days; no external order or payment is sent."
        if supplier:
            data["supplier_id"] = self.rows[supplier]["id"]
        if kind == "request-for-quotation":
            data["supplier_ids"] = [self.rows[k]["id"] for k in invited]
        if kind == "supplier-quotation":
            data.update(valid_upto=self.day(90), supplier_reference="SAMPLE-QUOTE-" + key.upper())
        if kind == "purchase-order":
            data["price_list_id"] = self.rows["price-standard"]["id"]
        if kind == "purchase-invoice":
            data.update(bill_no="SAMPLE-" + (bill or key.upper()), bill_date=self.day(when), due_date=self.day(due if due is not None else when + 30))
        if kind == "purchase-receipt":
            data["delivery_note"] = "SAMPLE-DELIVERY-" + key.upper()
        row = self.create(key, kind, title, data, lines)
        if submit:
            row = self.act(key)
        if state:
            row = self.act(key, state, reason="SAMPLE ONLY: demonstrate " + state)
        return row

    def masters(self):
        for key, title in [("sg-yarn","Textile Raw Materials"),("sg-pack","Packaging"),("sg-industrial","Industrial Maintenance"),("sg-general","General Supplies")]:
            self.create(key,"supplier-group",title)
        for key, title in [("ig-yarn","Yarn and Fibres"),("ig-pack","Packaging Materials"),("ig-spares","Machine Spares"),("ig-safety","Safety Equipment"),("ig-office","Office Supplies"),("ig-service","Purchased Services")]:
            self.create(key,"item-group",title)
        for key, title in [("wh-yarn","Raw Material Store"),("wh-general","General Store"),("wh-maint","Maintenance Store")]:
            self.create(key,"warehouse",title,dict(address="Fictional sample location in Lahore; not a real delivery address",disabled=False))
        suppliers = [
            ("sup-yarn","Indus Yarn Supply","sg-yarn","yarn"),
            ("sup-pack","Crescent Packaging Supply","sg-pack","packaging"),
            ("sup-industrial","Punjab Industrial Services","sg-industrial","industrial"),
            ("sup-general","Atlas Office and Safety Supply","sg-general","general"),
        ]
        for key, title, group, email in suppliers:
            self.create(key,"supplier",title,dict(supplier_type="Company",group_id=self.rows[group]["id"],country="Pakistan",
                email=f"orders@{email}.sample.invalid",payment_terms="SAMPLE supplier — Net 30 days",disabled=False))
            self.create(key+"-address","address",title+" Address",dict(supplier_id=self.rows[key]["id"],
                address_line="Fictional Sample Street — not a real delivery address",city="Lahore",country="Pakistan",postal_code=""))
            self.create(key+"-contact","contact",title+" Sales Desk",dict(supplier_id=self.rows[key]["id"],
                email=f"sales@{email}.sample.invalid",designation="Fictional sales contact"))
        item_data = [
            ("cotton","Cotton Yarn 30/1","YARN-C30","ig-yarn","Kg","860","1000",True),
            ("polyester","Polyester Yarn 150D","YARN-P150","ig-yarn","Kg","420","400",True),
            ("carton","Export Carton 5-ply","PACK-CARTON","ig-pack","Nos","185","1500",True),
            ("film","Stretch Film 500mm","PACK-FILM","ig-pack","Roll","1450","80",True),
            ("bearing","Machine Bearing 6205","SPARE-6205","ig-spares","Nos","2350","30",True),
            ("belt","Loom Drive Belt","SPARE-BELT","ig-spares","Nos","1680","20",True),
            ("gloves","Safety Gloves","PPE-GLOVE","ig-safety","Pair","220","100",True),
            ("goggles","Safety Goggles","PPE-GOGGLE","ig-safety","Nos","480","40",True),
            ("paper","A4 Paper 80gsm","OFFICE-A4","ig-office","Ream","1250","60",True),
            ("toner","Printer Toner Cartridge","OFFICE-TONER","ig-office","Nos","7800","10",True),
            ("maintenance","Preventive Loom Maintenance","SERVICE-MAINT","ig-service","Hour","2500","0",False),
            ("calibration","Instrument Calibration","SERVICE-CAL","ig-service","Job","12000","0",False),
        ]
        self.create("price-standard","price-list","Standard Buying PKR",dict(currency="PKR",enabled=True))
        self.create("price-preferred","price-list","Preferred Supplier Buying PKR",dict(currency="PKR",enabled=True))
        for key, title, code, group, uom, rate, reorder, stock in item_data:
            self.create(key,"item",title,dict(item_code="SAMPLE-"+code,group_id=self.rows[group]["id"],uom=uom,
                default_rate=rate,reorder_level=reorder,is_stock_item=stock,purchase_enabled=True,disabled=False,
                description="Fictional sample item for saved Buying workflows: "+title))
            for price_list, multiplier in [("price-standard",Decimal("1")),("price-preferred",Decimal("0.95"))]:
                self.create("price-"+key+"-"+price_list,"item-price",title+" / "+self.rows[price_list]["title"],
                    dict(item_id=self.rows[key]["id"],price_list_id=self.rows[price_list]["id"],
                         rate=str((Decimal(rate)*multiplier).quantize(Decimal("0.01"))),valid_from=self.day(-90),valid_upto=self.day(365)))
        for key, title, weight, value in [("quality","Quality",50,96),("delivery","On-time Delivery",30,89),("response","Response",20,92)]:
            self.create("variable-"+key,"scorecard-variable",title+" Measurement",dict(value=str(value),description=NOTICE))
            self.create("criterion-"+key,"scorecard-criteria",title,dict(weight=str(weight),variable_id=self.rows["variable-"+key]["id"],description=NOTICE))
        # Existing company standing policies, if any, remain authoritative.
        if not [r for r in s.records(self.db,self.company,"scorecard-standing") if not r.archived]:
            for key, title, low, high in [("review","Needs Review",0,60),("approved","Approved",60,85),("preferred","Preferred",85,100)]:
                self.create("standing-"+key,"scorecard-standing",title,dict(minimum=str(low),maximum=str(high)))
        for i,(key,title,_,_) in enumerate(suppliers):
            self.create("assessment-"+key,"supplier-scorecard",title+" Assessment",dict(supplier_id=self.rows[key]["id"],
                from_date=self.day(-60),to_date=self.day(0),notes=NOTICE,
                scores=[dict(criterion_id=self.rows["criterion-"+k]["id"],score=str(score-i*3)) for k,score in [("quality",96),("delivery",89),("response",92)]]))

    def journey(self, key, title, supplier, quantities, start, warehouse):
        self.document(key+"-mr","material-request",title+" Requirement",
            [self.line(k,q,warehouse=warehouse) for k,q in quantities],start,due=start+14)
        self.document(key+"-rfq","request-for-quotation",title+" RFQ",
            [self.line(k,q,source=key+"-mr") for k,q in quantities],start+1,due=start+14,invited=[supplier])
        self.document(key+"-quote","supplier-quotation",title+" Supplier Quotation",
            [self.line(k,q,source=key+"-rfq") for k,q in quantities],start+2,due=start+14,supplier=supplier)
        self.document(key+"-po","purchase-order",title+" Purchase Order",
            [self.line(k,q,source=key+"-quote") for k,q in quantities],start+3,due=start+14,supplier=supplier)

    def purchasing(self):
        self.journey("yarn","Cotton Yarn November", "sup-yarn",[("cotton",500)],-35,"wh-yarn")
        self.document("yarn-receipt","purchase-receipt","Cotton Yarn Delivery",[self.line("cotton",500,source="yarn-po")],-24,supplier="sup-yarn")
        self.document("yarn-invoice","purchase-invoice","Cotton Yarn Supplier Invoice",[self.line("cotton",500,source="yarn-receipt")],-23,due=-3,supplier="sup-yarn")
        self.document("yarn-return","purchase-return","Return Damaged Cotton Yarn",[self.line("cotton",25,source="yarn-receipt")],-10,supplier="sup-yarn")
        self.document("yarn-debit","debit-note","Credit for Returned Cotton Yarn",[self.line("cotton",25,source="yarn-invoice")],-9,supplier="sup-yarn")

        self.journey("pack","Export Packaging", "sup-pack",[("carton",1000),("film",60)],-21,"wh-general")
        self.document("pack-receipt","purchase-receipt","Packaging Partial Delivery",[self.line("carton",500,source="pack-po"),self.line("film",30,source="pack-po")],-10,supplier="sup-pack")
        self.document("pack-invoice","purchase-invoice","Packaging Partial Invoice",[self.line("carton",250,source="pack-receipt"),self.line("film",15,source="pack-receipt")],-8,due=22,supplier="sup-pack")

        self.journey("spares","Loom Maintenance Spares", "sup-industrial",[("bearing",20),("belt",12)],-28,"wh-maint")
        self.document("spares-receipt","purchase-receipt","Machine Spares Delivery",[self.line("bearing",20,source="spares-po"),self.line("belt",12,source="spares-po")],-16,supplier="sup-industrial")
        self.document("spares-invoice","purchase-invoice","Machine Spares Invoice",[self.line("bearing",20,source="spares-receipt"),self.line("belt",12,source="spares-receipt")],-15,due=15,supplier="sup-industrial")

        self.document("service-mr","material-request","Loom Service Requirement",[self.line("maintenance",8),self.line("calibration",2)],-14,due=-4)
        self.document("service-po","purchase-order","Maintenance and Calibration Order",[self.line("maintenance",8,source="service-mr"),self.line("calibration",2,source="service-mr")],-12,due=-4,supplier="sup-industrial")
        self.document("service-invoice","purchase-invoice","Maintenance Service Invoice",[self.line("maintenance",8,source="service-po"),self.line("calibration",2,source="service-po")],-4,due=26,supplier="sup-industrial")

        self.document("office-po","purchase-order","Office Replenishment",[self.line("paper",50,warehouse="wh-general"),self.line("toner",12,warehouse="wh-general")],-3,due=7,supplier="sup-general")
        self.document("hold-po","purchase-order","Polyester Delivery on Hold",[self.line("polyester",300,warehouse="wh-yarn")],-7,due=7,supplier="sup-yarn",state="hold")

        self.document("safety-mr","material-request","Safety Equipment Requirement",[self.line("gloves",100,warehouse="wh-general"),self.line("goggles",40,warehouse="wh-general")],-6,due=8)
        self.document("safety-rfq","request-for-quotation","Safety Equipment RFQ",[self.line("gloves",100,source="safety-mr"),self.line("goggles",40,source="safety-mr")],-5,due=8,invited=["sup-general","sup-industrial"])
        self.document("safety-quote-a","supplier-quotation","Safety Quote - Atlas",[self.line("gloves",100,source="safety-rfq"),self.line("goggles",40,source="safety-rfq")],-4,due=8,supplier="sup-general")
        self.document("safety-quote-b","supplier-quotation","Safety Quote - Punjab",[self.line("gloves",100,source="safety-rfq",rate="230"),self.line("goggles",40,source="safety-rfq",rate="465")],-3,due=8,supplier="sup-industrial")
        self.document("safety-po-draft","purchase-order","Safety Order Awaiting Approval",[self.line("gloves",100,source="safety-quote-a"),self.line("goggles",40,source="safety-quote-a")],-2,due=8,supplier="sup-general",submit=False)

        self.document("pending-mr","material-request","Additional Yarn Requirement",[self.line("polyester",200,warehouse="wh-yarn")],-1,due=14)
        self.document("pending-rfq","request-for-quotation","Yarn RFQ Awaiting Response",[self.line("polyester",200,source="pending-mr")],0,due=14,invited=["sup-yarn"])
        self.document("draft-mr","material-request","Next Month Office Requirement",[self.line("paper",80,warehouse="wh-general")],0,due=21,submit=False)

        self.document("cancelled-po","purchase-order","Cancelled Toner Order",[self.line("toner",5,warehouse="wh-general")],-5,due=5,supplier="sup-general")
        self.act("cancelled-po","cancel",reason="SAMPLE ONLY: supplier could not meet the required date")
        amended = self.act("cancelled-po","amend")
        self.rows["amended-po"] = amended
        raw = {k:v for k,v in amended["data"].items() if not k.startswith("_")}
        payload = RecordInput(title="SAMPLE - Revised Toner Order Awaiting Approval",data=raw,version=amended["version"],
            items=[{k:l[k] for k in ("item_id","warehouse_id","source_line_id","qty","rate","discount","tax","description")} for l in amended["items"]])
        self.rows["amended-po"] = edit(amended["id"],payload,company=self.company,actor=self.actor,db=self.db)

    def manifest(self):
        rows = {key:self.refresh(key) for key in self.rows}
        return dict(batch_key=BATCH_KEY,company=self.company,as_of=self.as_of.isoformat(),notice=NOTICE,
            counts=dict(Counter(r["kind"] for r in rows.values())),
            records={key:dict(id=r["id"],code=r["code"],kind=r["kind"],title=r["title"],status=r["status"]) for key,r in rows.items()})


def seed_database(engine, company, actor_username, as_of):
    """All-or-nothing batch; nested API commits release savepoints only."""
    if not company.strip() or company == "__site__":
        raise ValueError("An actual company name is required")
    with engine.connect() as connection:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        try:
            with Session(bind=connection,join_transaction_mode="create_savepoint",autoflush=False) as db:
                actor=db.scalar(select(User).where(User.username==actor_username,User.is_active.is_(True)))
                if actor is None:
                    raise ValueError("An existing active CFO / Purchase Manager actor is required")
                manage(actor)
                batch=db.get(BuyingSeedBatch,(company,BATCH_KEY))
                if batch:
                    result={**batch.manifest,"already_seeded":True}
                else:
                    builder=SampleBuilder(db,company,actor,as_of)
                    builder.masters()
                    builder.purchasing()
                    result=builder.manifest()
                    db.add(BuyingSeedBatch(company=company,batch_key=BATCH_KEY,actor_id=actor.id,manifest=result))
                    s.commit(db)
                    result={**result,"already_seeded":False}
            connection.commit()
            return result
        except BaseException:
            connection.rollback()
            raise


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--company',required=True)
    parser.add_argument('--actor',required=True,help='Existing CFO / Purchase Manager username; no password is changed')
    parser.add_argument('--as-of',type=date.fromisoformat,default=date.today())
    parser.add_argument('--apply',action='store_true',help='Actually save the labelled sample batch')
    parser.add_argument('--manifest',type=Path,help='Optional output path for the non-sensitive sample-record manifest')
    args=parser.parse_args()
    from app.database import DATABASE_URL, engine
    url=make_url(DATABASE_URL)
    expected=Path(__file__).resolve().parents[2]/'arg_erp.db'
    if url.get_backend_name()!='sqlite' or not url.database or Path(url.database).resolve()!=expected:
        raise SystemExit('Sample seeding is restricted to this project\'s local arg_erp.db')
    if not args.apply:
        print(f'Preview only: labelled Buying masters and purchasing workflows for {args.company}. Use --apply to save. No data changed.')
        return
    BuyingSeedBatch.__table__.create(engine,checkfirst=True)
    result=seed_database(engine,args.company,args.actor,args.as_of)
    if args.manifest:
        args.manifest.parent.mkdir(parents=True,exist_ok=True)
        args.manifest.write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf-8')
    print(json.dumps({k:v for k,v in result.items() if k!='records'},indent=2,ensure_ascii=False))


if __name__=='__main__':
    main()

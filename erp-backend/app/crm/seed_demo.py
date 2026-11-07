"""Explicit, atomic and repeatable fictional data for the local CRM workspace."""
import argparse
import json
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path

from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.crm import api
from app.crm.models import CRMRecord, CRMSeedBatch

BATCH_KEY = "crm-sample-v1"
NOTICE = "FICTIONAL SAMPLE DATA: for CRM workflow testing only. No real sale, contract, service visit, email or SMS is represented or sent."


class SampleBuilder:
    def __init__(self, db, company, as_of):
        self.db, self.company, self.as_of = db, company, as_of
        self.rows = {}

    def day(self, offset):
        return (self.as_of + timedelta(days=offset)).isoformat()

    def create(self, key, kind, title, data=None, status="", party=None, due=None, next_action="", owner=None):
        if key in self.rows:
            raise ValueError("Duplicate sample key: " + key)
        values = dict(data or {})
        if any(f["key"] == "notes" for f in api.CATALOG[kind]["fields"]):
            values.setdefault("notes", NOTICE)
        result = api.create_record(kind, api.RecordInput(
            title="SAMPLE - " + title, status=status, data=values,
            party_id=self.rows[party]["id"] if party else None,
            due_date=self.day(due) if due is not None else None, next_action=next_action,
            owner=owner or self.rows.get("rep-lahore", {}).get("title", "SAMPLE - CRM Team")),
            company=self.company, db=self.db)
        self.rows[key] = result
        return result

    def fresh(self, key):
        self.rows[key] = api.serialize(api.find(self.db, self.rows[key]["id"], self.company), self.db)
        return self.rows[key]

    def update(self, key, *, data=None, **changes):
        row = self.fresh(key)
        payload = {k: row[k] for k in ("title", "status", "owner", "next_action", "due_date", "party_id", "data", "version")}
        payload["data"] = {**payload["data"], **(data or {})}
        payload.update(changes)
        self.rows[key] = api.update_record(row["id"], api.RecordInput(**payload), company=self.company, db=self.db)
        return self.rows[key]

    def convert(self, source, target, key):
        row = self.fresh(source)
        fn = api.create_deal if target == "opportunity" else api.create_customer
        self.rows[key] = fn(row["id"], api.ActionInput(version=row["version"]), company=self.company, db=self.db)
        return self.rows[key]

    def setup(self):
        for key, kind, title, data in [
            ("source-web", "lead-source", "Website Enquiry", {}),
            ("source-referral", "lead-source", "Customer Referral", {}),
            ("source-expo", "lead-source", "Textile Exhibition", {}),
            ("territory-lahore", "territory", "Lahore Region", {}),
            ("territory-karachi", "territory", "Karachi Region", {}),
            ("territory-export", "territory", "Export Markets", {}),
            ("group-retail", "customer-group", "Retail Accounts", {}),
            ("group-wholesale", "customer-group", "Wholesale Accounts", {}),
            ("group-export", "customer-group", "Export Accounts", {}),
            ("rep-lahore", "sales-person", "Lahore Sales Team", {"email": "lahore@sales.sample.invalid"}),
            ("rep-karachi", "sales-person", "Karachi Sales Team", {"email": "karachi@sales.sample.invalid"}),
            ("rep-export", "sales-person", "Export Sales Team", {"email": "export@sales.sample.invalid"}),
            ("stage-review", "sales-stage", "Enterprise Review", {"probability": "60"}),
        ]:
            self.create(key, kind, title, data)

    def relationships(self):
        names = ["Northstar Retail", "Crescent Home Textiles", "Atlas Wholesale", "Mehran Apparel", "Bluewater Exports", "Summit Furnishings"]
        values = [("1250000", "PKR", "70"), ("875000", "PKR", "45"), ("2400000", "PKR", "80"),
                  ("650000", "PKR", "35"), ("18000", "USD", "65"), ("9500", "USD", "50")]
        for i, name in enumerate(names):
            source = ["source-web", "source-referral", "source-expo"][i % 3]
            rep = ["rep-lahore", "rep-karachi", "rep-export"][i % 3]
            self.create(f"lead-{i}", "lead", name + " Enquiry", dict(email=f"enquiries@account{i}.sample.invalid",
                organization="SAMPLE - " + name, qualification_status="Qualified", source=self.rows[source]["title"]),
                status="Interested", due=[-3, 0, 2, 5, -1, 7][i], next_action="SAMPLE follow-up: confirm purchasing requirements", owner=self.rows[rep]["title"])
            self.convert(f"lead-{i}", "opportunity", f"deal-{i}")
            amount, currency, probability = values[i]
            self.update(f"deal-{i}", title="SAMPLE - " + name + " Supply Opportunity", data=dict(amount=amount, currency=currency,
                probability=probability, sales_stage=["Qualification", "Proposal", "Negotiation"][i % 3],
                expected_closing=self.day([7, 14, 21, 10, 30, 12][i]), source=self.rows[source]["title"]))
            self.convert(f"lead-{i}", "customer", f"customer-{i}")
            self.update(f"customer-{i}", data=dict(customer_group=self.rows[["group-retail", "group-wholesale", "group-export"][i % 3]]["title"],
                territory=self.rows[["territory-lahore", "territory-karachi", "territory-export"][i % 3]]["title"],
                address="Fictional sample address, not a real delivery location"))
            self.create(f"contact-{i}", "contact", name + " Purchasing Desk", dict(email=f"purchasing@account{i}.sample.invalid", job_title="Fictional purchasing contact"), party=f"customer-{i}")
        self.update("deal-2", status="Closed", data=dict(outcome="Won", probability="100", lost_reason="SAMPLE outcome: proposal accepted; no sales order or revenue posted"))
        self.update("deal-3", status="Lost", data=dict(outcome="Lost", probability="0", lost_reason="SAMPLE outcome: budget postponed"))
        for i, status in enumerate(["Lead", "Open", "Replied", "Interested", "Do Not Contact", "Open"]):
            self.create(f"new-lead-{i}", "lead", ["Harbor Retail", "Orchard Fabrics", "Metro Garments", "Saffron Interiors", "Vertex Trading", "Pioneer Uniforms"][i] + " Enquiry",
                dict(email=f"new{i}@leads.sample.invalid", organization=f"SAMPLE - New Account {i+1}",
                     qualification_status="In Process" if i % 2 else "Unqualified", source=self.rows[["source-web", "source-expo"][i % 2]]["title"]),
                status=status, due=i-2 if status != "Do Not Contact" else None,
                next_action="Do not contact — fictional restricted lead" if status == "Do Not Contact" else "SAMPLE follow-up: assess requirements")
        for i, name in enumerate(["Silverline Stores", "Riverbend Hospitality", "Maple Export House", "Parkway Clothing"]):
            self.create(f"prospect-{i}", "prospect", name, dict(email=f"contact@prospect{i}.sample.invalid"), due=i+4)
        self.create("prospect-deal-0", "opportunity", "Hospitality Linen Pilot", dict(amount="420000", currency="PKR", probability="30", sales_stage="Qualification", expected_closing=self.day(20), outcome="In progress"), party="prospect-1", due=4)
        self.create("prospect-deal-1", "opportunity", "Export Fabric Trial", dict(amount="12000", currency="USD", probability="60", sales_stage="Proposal", expected_closing=self.day(28), outcome="In progress"), party="prospect-2", due=6)

    def activity_and_service(self):
        for i in range(6):
            for step, delta in [("followup", i-2), ("meeting", i+3)]:
                self.create(f"activity-{i}-{step}", "activity", f"Account {i+1} {step.title()}",
                    dict(activity_type="Follow-up" if step == "followup" else "Meeting", notes=NOTICE),
                    status="Completed" if i == 2 and step == "followup" else "Open", party=f"customer-{i}",
                    due=delta, next_action="SAMPLE: record outcome after the conversation")
            self.create(f"communication-{i}", "communication", f"Account {i+1} Enquiry Conversation", dict(channel="Email" if i % 2 else "Phone",
                direction="Incoming", message=NOTICE + " Fictional discussion of order quantities and lead time."), party=f"customer-{i}")
            if i < 4:
                self.create(f"appointment-{i}", "appointment", f"Account {i+1} Product Review", dict(email=f"purchasing@account{i}.sample.invalid",
                    scheduled_at=self.day(i+1)+"T10:30", notes=NOTICE), party=f"customer-{i}", due=i+1)
        for i, target in enumerate(["Open", "Replied", "On Hold", "Resolved", "Closed"]):
            self.create(f"service-{i}", "service-request", ["Fabric Specification Question", "Delivery Packaging Enquiry", "Awaiting Customer Measurements", "Product Care Guidance", "Sample Swatch Issue"][i],
                dict(description=NOTICE + " Fictional support request for demonstration.", priority=["High", "Medium", "Low", "Medium", "Low"][i], category="Support"), party=f"customer-{i}", due=i-2)
            if target != "Open":
                self.update(f"service-{i}", status=target, data={"resolution": "SAMPLE: guidance provided and customer response recorded"} if target in {"Resolved", "Closed"} else {})
        for i, state in enumerate(["Active", "Draft", "Expired"]):
            self.create(f"contract-{i}", "contract", f"Account {i+1} Service Agreement", dict(start_date=self.day(-30), end_date=self.day(-1 if state == "Expired" else 180),
                terms=NOTICE + " Non-binding fictional sample terms; no agreement is executed."), status=state, party=f"customer-{i}")
        for i in range(2):
            self.create(f"schedule-{i}", "maintenance-schedule", f"Account {i+1} Maintenance Plan", dict(start_date=self.day(-10), end_date=self.day(30),
                items=[dict(item="SAMPLE - Demonstration Loom", scheduled_date=self.day(i+7))]), party=f"customer-{i}", due=i+7)
            self.create(f"visit-{i}", "maintenance-visit", f"Account {i+1} Maintenance Visit", dict(visit_date=self.day(-2+i), maintenance_type="Scheduled",
                completion_status="Fully Completed" if i == 0 else "Partially Completed", item="SAMPLE - Demonstration Loom", serial_number=f"SAMPLE-LOOM-{i+1:03d}",
                work_done=NOTICE + " Fictional inspection, cleaning and adjustments."), party=f"customer-{i}")
            if i == 0:
                self.update(f"schedule-{i}", status="Submitted")
                self.update(f"visit-{i}", status="Submitted")
            self.create(f"warranty-{i}", "warranty-claim", f"Account {i+1} Warranty Enquiry", dict(complaint_date=self.day(-5), complaint=NOTICE + " Fictional bearing-noise complaint.",
                item="SAMPLE - Demonstration Loom", serial_number=f"SAMPLE-LOOM-{i+1:03d}", coverage="Under Warranty"), party=f"customer-{i}")
            if i == 1:
                self.update(f"warranty-{i}", status="Closed", data=dict(resolution="SAMPLE: fictional component inspection completed"))

    def marketing(self):
        for i, title in enumerate(["Winter Textile Preview", "Retail Partner Outreach"]):
            self.create(f"campaign-{i}", "campaign", title, dict(start_date=self.day(-7 if i == 0 else 3), end_date=self.day(30)), status="Active" if i == 0 else "Planned")
            recipients="\n".join(f"purchasing@account{n}.sample.invalid" for n in range(i*3,i*3+3))
            self.create(f"audience-{i}", "email-group", title + " Audience", dict(subscribers=recipients))
            self.create(f"email-plan-{i}", "email-campaign", title + " Email Plan", dict(campaign=self.rows[f"campaign-{i}"]["title"], start_date=self.day(i+2), recipients=recipients))
            self.create(f"sms-draft-{i}", "sms-center", title + " SMS Draft", dict(recipients="SAMPLE-NO-LIVE-RECIPIENT", message=NOTICE + " Fictional outreach draft."))
        self.create("sms-log", "sms-log", "Fictional Historical SMS Entry", dict(message=NOTICE + " This is a sample log, not a delivery confirmation.", external_reference="SAMPLE-NOT-SENT"))

    def manifest(self):
        rows={key:self.fresh(key) for key in self.rows}
        for row in rows.values():
            api.event(self.db,api.find(self.db,row["id"],self.company),"Sample import",NOTICE)
        api.commit(self.db)
        return dict(batch_key=BATCH_KEY,company=self.company,as_of=self.as_of.isoformat(),notice=NOTICE,
            counts=dict(Counter(r["kind"] for r in rows.values())),
            records={key:dict(id=r["id"],code=r["code"],kind=r["kind"],title=r["title"],status=r["status"]) for key,r in rows.items()})


def seed_database(engine,company,as_of):
    if not company.strip() or company=="__site__":
        raise ValueError("An actual company name is required")
    with engine.connect() as connection:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        try:
            with Session(bind=connection,join_transaction_mode="create_savepoint",autoflush=False) as db:
                existing=db.get(CRMSeedBatch,(company,BATCH_KEY))
                if existing:
                    result={**existing.manifest,"already_seeded":True}
                else:
                    builder=SampleBuilder(db,company,as_of)
                    builder.setup()
                    builder.relationships()
                    builder.activity_and_service()
                    builder.marketing()
                    result=builder.manifest()
                    db.add(CRMSeedBatch(company=company,batch_key=BATCH_KEY,manifest=result))
                    api.commit(db)
                    result={**result,"already_seeded":False}
            connection.commit()
            return result
        except BaseException:
            connection.rollback()
            raise


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--company',required=True)
    parser.add_argument('--as-of',type=date.fromisoformat,default=date.today())
    parser.add_argument('--apply',action='store_true')
    parser.add_argument('--manifest',type=Path)
    args=parser.parse_args()
    from app.database import DATABASE_URL,engine
    url=make_url(DATABASE_URL)
    expected=Path(__file__).resolve().parents[2]/'arg_erp.db'
    if url.get_backend_name()!='sqlite' or not url.database or Path(url.database).resolve()!=expected:
        raise SystemExit("Sample seeding is restricted to this project's local arg_erp.db")
    if not args.apply:
        print(f'Preview only: labelled CRM relationships, pipeline, activity, service and marketing samples for {args.company}. Use --apply to save. No data changed.')
        return
    CRMSeedBatch.__table__.create(engine,checkfirst=True)
    result=seed_database(engine,args.company,args.as_of)
    if args.manifest:
        args.manifest.parent.mkdir(parents=True,exist_ok=True)
        args.manifest.write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf-8')
    print(json.dumps({k:v for k,v in result.items() if k!='records'},indent=2,ensure_ascii=False))


if __name__=='__main__':
    main()

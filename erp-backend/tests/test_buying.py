"""Buying workflows through authenticated HTTP using isolated SQLite databases."""
import csv
import io
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session

from app.buying.api import router
from app.buying import storage
from app.buying.catalog import CATALOG
from app.buying.models import BuyingEvent, BuyingLine, BuyingPosting, BuyingRecord
from app.database import Base, get_db
from app.models.security import Role, User
from app.security import issue_session


class BuyingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.previous_storage_root = storage.STORAGE_ROOT
        storage.STORAGE_ROOT = Path(self.temp.name) / "private-uploads"
        self.engine = create_engine(f"sqlite:///{Path(self.temp.name) / 'buying.db'}", connect_args={"check_same_thread": False, "timeout": 15})
        @event.listens_for(self.engine, "connect")
        def enable_fk(c, _):
            c.execute("PRAGMA foreign_keys=ON")
        Base.metadata.create_all(self.engine)
        self.app = FastAPI()
        self.app.include_router(router)
        def database():
            with Session(self.engine) as db:
                yield db
        self.app.dependency_overrides[get_db] = database
        self.client = TestClient(self.app, raise_server_exceptions=True)
        with Session(self.engine) as db:
            cfo = User(username="buyer", email="buyer@example.test", password_hash="unused", roles=[Role(name="CFO")])
            employee = User(username="employee", email="employee@example.test", password_hash="unused", roles=[Role(name="EMPLOYEE")])
            purchase_user = User(username="purchase-user", email="purchase@example.test", password_hash="unused", roles=[Role(name="Purchase User")])
            db.add_all([cfo, employee, purchase_user])
            db.commit()
            self.token, _ = issue_session(db, cfo)
            self.employee_token, _ = issue_session(db, employee)
            self.purchase_token, _ = issue_session(db, purchase_user)
        self.company = "Company A"
        self.today = date.today().isoformat()
        self.group = self.create("item-group", "Materials")
        self.item = self.create("item", "Steel", {"item_code": "STEEL", "group_id": self.group["id"], "uom": "Kg", "is_stock_item": True, "purchase_enabled": True, "reorder_level": "20"})
        self.warehouse = self.create("warehouse", "Stores")
        self.supplier = self.create("supplier", "Test supplier", {"supplier_type": "Company"})

    def tearDown(self):
        storage.STORAGE_ROOT = self.previous_storage_root
        self.client.close()
        self.engine.dispose()
        self.temp.cleanup()

    def call(self, method, path, body=None, company=None, token=None, **params):
        return self.client.request(method, "/api/buying" + path,
            params={"company": company or self.company, **params}, json=body,
            headers={"Authorization": "Bearer " + (token or self.token)})

    def create(self, kind, title="Test document", data=None, items=None, company=None):
        r = self.call("POST", "/records/" + kind, {"title": title, "data": data or {}, "items": items or []}, company=company)
        self.assertEqual(r.status_code, 201, r.text)
        return r.json()

    def line(self, qty="10", rate="100", **changes):
        return dict(item_id=self.item["id"], warehouse_id=self.warehouse["id"], qty=qty, rate=rate, discount="10", tax="17", **changes)

    def common(self, **changes):
        return dict(date=self.today, required_by=self.today, currency="PKR", **changes)

    def fresh(self, row):
        r = self.call("GET", f'/record/{row["id"]}')
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["record"]

    def payload(self, row, **changes):
        fields = {f["key"] for f in CATALOG[row["kind"]]["fields"]}
        data = {k: v for k, v in row["data"].items() if k in fields or k == "scores"}
        if "scores" in data:
            data["scores"] = [{k: s[k] for k in ("criterion_id", "score")} for s in data["scores"]]
        p = dict(title=row["title"], data=data, version=row["version"], items=[{k: l[k] for k in ("item_id", "warehouse_id", "source_line_id", "qty", "rate", "discount", "tax", "description")} for l in row["items"]])
        p.update(changes)
        return p

    def save(self, row, data=None, **changes):
        p = self.payload(row, **changes)
        if data:
            p["data"].update(data)
        r = self.call("PUT", f'/record/{row["id"]}', p)
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def action(self, row, action="submit", expected=200, **changes):
        r = self.call("POST", f'/record/{row["id"]}/action', dict(action=action, version=row["version"], **changes))
        self.assertEqual(r.status_code, expected, r.text)
        return r.json()

    def order(self, qty="10"):
        return self.action(self.create("purchase-order", data=self.common(supplier_id=self.supplier["id"]), items=[self.line(qty)]))

    def receipt(self, order):
        return self.action(self.action(order, "convert", target="purchase-receipt"))

    def invoice(self, receipt, bill="INV-001"):
        draft = self.action(receipt, "convert", target="purchase-invoice")
        draft = self.save(draft, data={"bill_no": bill})
        return self.action(draft)

    def test_full_procurement_journey_and_audited_postings(self):
        mr = self.action(self.create("material-request", data=self.common(), items=[self.line()]))
        rfq = self.action(mr, "convert", target="request-for-quotation")
        rfq = self.action(self.save(rfq, data={"supplier_ids": [self.supplier["id"]]}))
        quote = self.action(rfq, "convert", target="supplier-quotation")
        quote = self.action(self.save(quote, data={"supplier_id": self.supplier["id"]}))
        order = self.action(self.action(quote, "convert", target="purchase-order"))
        self.assertEqual(self.fresh(mr)["status"], "Ordered")
        self.assertEqual(self.fresh(quote)["status"], "Ordered")
        self.assertEqual(order["grand_total"], "1053.00")
        receipt = self.receipt(order)
        invoice = self.invoice(receipt)
        self.assertEqual(self.fresh(order)["status"], "Completed")
        detail = self.call("GET", f'/record/{invoice["id"]}').json()
        self.assertEqual(len(detail["sources"]), 5)
        self.assertEqual(sum(Decimal(p["debit"]) for p in detail["postings"]), Decimal("1053.00"))
        self.assertEqual(sum(Decimal(p["credit"]) for p in detail["postings"]), Decimal("1053.00"))
        self.assertTrue(all(e["actor"] == "buyer" for e in detail["events"]))
        balance = self.call("GET", "/report/stock-balance").json()["rows"][0]
        self.assertEqual(Decimal(balance["received_balance"]), 10)
        self.assertEqual(self.call("GET", "/summary").json()["spend"], {"PKR": "1053.00"})
        with Session(self.engine) as db:
            self.assertEqual(len(db.scalars(select(BuyingRecord)).all()), 10)

    def test_partial_receipt_and_over_receipt_are_checked_at_submission(self):
        order = self.order()
        r1 = self.action(order, "convert", target="purchase-receipt")
        p = self.payload(r1)
        p["items"][0]["qty"] = "4"
        r1 = self.action(self.save(r1, items=p["items"]))
        self.assertEqual(self.fresh(order)["status"], "To Receive and Bill")
        r2 = self.action(order, "convert", target="purchase-receipt")
        self.assertEqual(Decimal(r2["items"][0]["qty"]), 6)
        p = self.payload(r2)
        p["items"][0]["qty"] = "7"
        r2 = self.save(r2, items=p["items"])
        self.action(r2, expected=409)
        p["items"][0]["qty"] = "6"
        r2 = self.action(self.save(r2, items=p["items"]))
        self.assertEqual(self.fresh(order)["status"], "To Bill")
        self.action(order, "convert", expected=409, target="purchase-receipt")
        self.action(r2, expected=409)

    def test_two_concurrent_receipts_cannot_over_receive(self):
        order = self.order()
        drafts = [self.action(order, "convert", target="purchase-receipt") for _ in range(2)]
        def submit(row):
            return self.call("POST", f'/record/{row["id"]}/action', {"action": "submit", "version": row["version"]}).status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(submit, drafts)), [200, 409])
        self.assertEqual(Decimal(self.call("GET", "/report/stock-balance").json()["rows"][0]["received_balance"]), 10)

    def test_invoices_debit_notes_returns_and_cancellation_reversals(self):
        order = self.order()
        receipt = self.receipt(order)
        invoice = self.invoice(receipt)
        self.action(receipt, "cancel", expected=409, reason="Has invoice")
        debit = self.action(invoice, "convert", target="debit-note")
        debit = self.action(self.save(debit, data={"remarks": "Goods rejected"}))
        returned = self.action(receipt, "convert", target="purchase-return")
        returned = self.action(self.save(returned, data={"remarks": "Goods rejected"}))
        self.assertEqual(self.fresh(invoice)["status"], "Returned")
        self.assertEqual(self.call("GET", "/report/supplier-payables").json()["totals"], {"PKR": "0.00"})
        self.assertEqual(Decimal(self.call("GET", "/report/stock-balance").json()["rows"][0]["received_balance"]), 0)
        self.action(debit, "cancel", reason="Reverse debit")
        self.action(returned, "cancel", reason="Reverse return")
        self.assertEqual(Decimal(self.call("GET", "/report/stock-balance").json()["rows"][0]["received_balance"]), 10)
        invoice = self.action(self.fresh(invoice), "cancel", reason="Wrong invoice")
        receipt = self.action(self.fresh(receipt), "cancel", reason="Wrong receipt")
        self.assertEqual(self.call("GET", "/report/supplier-payables").json()["totals"], {"PKR": "0.00"})
        self.assertEqual(Decimal(self.call("GET", "/report/stock-balance").json()["rows"][0]["received_balance"]), 0)
        amended = self.action(invoice, "amend")
        self.assertEqual(amended["amended_from"], invoice["id"])
        self.action(invoice, "amend", expected=409)

    def test_draft_and_submitted_edit_rules_and_optimistic_versions(self):
        row = self.create("material-request", data=self.common(), items=[self.line()])
        old = self.payload(row)
        row = self.save(row, title="Revised requirement")
        stale = self.call("PUT", f'/record/{row["id"]}', old)
        self.assertEqual(stale.status_code, 409)
        row = self.action(row)
        self.assertEqual(self.call("PUT", f'/record/{row["id"]}', self.payload(row)).status_code, 409)
        self.action(row, "archive", expected=422)
        self.action(row, "cancel", expected=422)
        self.action(row, "cancel", reason="Cancelled requirement")

    def test_source_supplier_currency_item_and_rate_must_match(self):
        order = self.order()
        receipt = self.action(order, "convert", target="purchase-receipt")
        p = self.payload(receipt)
        p["items"][0]["rate"] = "101"
        self.assertEqual(self.call("PUT", f'/record/{receipt["id"]}', p).status_code, 422)
        p = self.payload(receipt)
        p["data"]["currency"] = "USD"
        self.assertEqual(self.call("PUT", f'/record/{receipt["id"]}', p).status_code, 422)
        other = self.create("supplier", "Other", {"supplier_type": "Company"})
        p = self.payload(receipt)
        p["data"]["supplier_id"] = other["id"]
        self.assertEqual(self.call("PUT", f'/record/{receipt["id"]}', p).status_code, 422)

    def test_settings_are_site_wide_and_enforced(self):
        self.assertEqual(self.call("POST", "/records/purchase-receipt", {"title":"Unlinked", "data":self.common(supplier_id=self.supplier["id"]), "items":[self.line()]}).status_code, 422)
        settings = self.create("settings", "Buying Settings", {"po_required":False,"pr_required":False,"same_rate":True,"default_currency":"PKR"})
        other = self.call("GET", "/records/settings", company="Company B").json()
        self.assertEqual(other["rows"][0]["id"], settings["id"])
        direct = self.create("purchase-receipt", data=self.common(supplier_id=self.supplier["id"]), items=[self.line()])
        self.action(direct)
        self.assertEqual(self.call("POST", "/records/settings", {"title":"Duplicate", "data":settings["data"]}).status_code, 409)

    def test_service_items_invoice_from_order_without_stock_receipt(self):
        service = self.create("item", "Consulting", {"item_code":"SERVICE","group_id":self.group["id"],"uom":"Hour","is_stock_item":False,"purchase_enabled":True})
        line = self.line()
        line["item_id"] = service["id"]
        order = self.action(self.create("purchase-order",data=self.common(supplier_id=self.supplier["id"]),items=[line]))
        self.action(order,"convert",target="purchase-receipt",expected=409)
        invoice = self.action(order,"convert",target="purchase-invoice")
        self.action(self.save(invoice,data={"bill_no":"SERVICE-001"}))
        self.assertEqual(self.fresh(order)["status"],"Completed")

    def test_permissions_authentication_and_company_boundaries(self):
        self.assertEqual(self.client.get('/api/buying/catalog').status_code,401)
        self.assertEqual(self.call('GET','/summary',token=self.employee_token).status_code,403)
        row = self.create('material-request',data=self.common(),items=[self.line()])
        self.assertEqual(self.call('GET',f'/record/{row["id"]}',company='Company B').status_code,404)
        self.assertEqual(self.call('POST',f'/record/{row["id"]}/action',{'version':1,'action':'submit'},token=self.purchase_token).status_code,403)
        self.assertEqual(self.call('GET','/catalog',token=self.purchase_token).json()['can_manage'],False)
        bad = self.call('POST','/records/material-request',{'title':'Cross company','data':self.common(),'items':[self.line()]},company='Company B')
        self.assertEqual(bad.status_code,404)
        self.assertEqual(self.call('GET','/records/material-request',company='Company B').json()['total'],0)

    def test_validation_rejects_bad_quantities_dates_and_unknown_fields(self):
        for value in ['0','-1','NaN','Infinity','0.0000001']:
            with self.subTest(value=value):
                response=self.call('POST','/records/material-request',{'title':'Invalid','data':self.common(),'items':[self.line(value)]})
                self.assertEqual(response.status_code,422,response.text)
        invalid=self.common()
        invalid['date']='invalid'
        self.assertEqual(self.call('POST','/records/material-request',{'title':'Invalid','data':invalid,'items':[self.line()]}).status_code,422)
        self.assertEqual(self.call('POST','/records/supplier',{'title':'Invalid','data':{'supplier_type':'Company','is_admin':True}}).status_code,422)
        duplicate=self.call('POST','/records/material-request',{'title':'Duplicate rows','data':self.common(),'items':[self.line(),self.line()]})
        self.assertEqual(duplicate.status_code,422)

    def test_master_integrity_duplicate_names_codes_and_hierarchies(self):
        self.assertEqual(self.call('POST','/records/supplier',{'title':' TEST SUPPLIER ','data':{'supplier_type':'Company'}}).status_code,409)
        self.assertEqual(self.call('POST','/records/item',{'title':'Other steel','data':self.item['data']}).status_code,409)
        child=self.create('item-group','Child',{'parent_id':self.group['id']})
        p=self.payload(self.group)
        p['data']['parent_id']=child['id']
        self.assertEqual(self.call('PUT',f'/record/{self.group["id"]}',p).status_code,422)
        self.action(self.group,'archive',expected=409)
        order=self.order()
        p=self.payload(self.item)
        p['data']['uom']='Ton'
        self.assertEqual(self.call('PUT',f'/record/{self.item["id"]}',p).status_code,409)
        order=self.action(order,'hold')
        self.action(order,'convert',target='purchase-receipt',expected=422)
        order=self.action(order,'resume')
        order=self.action(order,'close')
        order=self.action(order,'reopen')
        self.assertEqual(order['state'],'Open')

    def test_supplier_invoice_duplicate_and_partial_overbilling(self):
        order=self.order()
        receipt=self.receipt(order)
        draft=self.action(receipt,'convert',target='purchase-invoice')
        p=self.payload(draft)
        p['items'][0]['qty']='4'
        invoice=self.action(self.save(draft,data={'bill_no':'BILL-1'},items=p['items']))
        second=self.action(receipt,'convert',target='purchase-invoice')
        self.assertEqual(Decimal(second['items'][0]['qty']),6)
        p=self.payload(second)
        p['data']['bill_no']='bill-1'
        self.assertEqual(self.call('PUT',f'/record/{second["id"]}',p).status_code,409)
        second=self.save(second,data={'bill_no':'BILL-2'})
        self.action(second)
        self.action(receipt,'convert',target='purchase-invoice',expected=409)

    def test_scorecards_prices_reports_and_csv_filters(self):
        c1=self.create('scorecard-criteria','Quality',{'weight':'3'})
        c2=self.create('scorecard-criteria','Delivery',{'weight':'1'})
        card=self.create('supplier-scorecard','Assessment',{'supplier_id':self.supplier['id'],'from_date':self.today,'to_date':self.today,'scores':[{'criterion_id':c1['id'],'score':'80'},{'criterion_id':c2['id'],'score':'100'}]})
        self.assertEqual(card['data']['score'],'85.00')
        price_list=self.create('price-list','Standard Buying',{'currency':'PKR','enabled':True})
        price=self.create('item-price','Steel buying price',{'item_id':self.item['id'],'price_list_id':price_list['id'],'rate':'125'})
        self.assertEqual(self.call('POST','/records/item-price',{'title':'Overlap','data':price['data']}).status_code,409)
        order=self.order()
        self.invoice(self.receipt(order))
        for name in self.call('GET','/catalog').json()['reports']:
            r=self.call('GET','/report/'+name)
            self.assertEqual(r.status_code,200,r.text)
            self.assertIn('rows',r.json())
        exported=self.call('GET','/report/purchase-analytics',export=True)
        self.assertIn('text/csv',exported.headers['content-type'])
        rows=list(csv.DictReader(io.StringIO(exported.text.lstrip('\ufeff'))))
        self.assertEqual(rows[0]['amount'],'1053.00')
        filtered=self.call('GET','/records/purchase-order',q=order['code']).json()
        self.assertEqual(filtered['total'],1)
        self.assertEqual(self.call('GET','/report/purchase-analytics',currency='USD').json()['rows'],[])
        self.assertEqual(self.call('GET','/report/purchase-analytics',start='2030-01-01',end='2020-01-01').status_code,422)

    def test_reversing_a_return_after_replacement_is_blocked(self):
        order = self.order()
        receipt = self.receipt(order)
        returned = self.action(receipt, 'convert', target='purchase-return')
        returned = self.action(self.save(returned, data={'remarks':'Rejected material'}))
        replacement = self.receipt(order)
        self.action(returned, 'cancel', expected=409, reason='Would over-receive')
        self.action(replacement, 'cancel', reason='Cancel replacement first')
        self.action(returned, 'cancel', reason='Return reversed')
        self.assertEqual(Decimal(self.call('GET','/report/stock-balance').json()['rows'][0]['received_balance']),10)

    def test_reversing_a_debit_after_rebilling_is_blocked(self):
        order = self.order()
        receipt = self.receipt(order)
        invoice = self.invoice(receipt)
        debit = self.action(invoice, 'convert', target='debit-note')
        debit = self.action(self.save(debit, data={'remarks':'Credit for replacement invoice'}))
        replacement = self.invoice(receipt, bill='INV-REPLACEMENT')
        self.action(debit, 'cancel', expected=409, reason='Would over-bill')
        self.action(replacement, 'cancel', reason='Cancel replacement first')
        self.action(debit, 'cancel', reason='Reverse debit')
        self.assertEqual(self.call('GET','/report/supplier-payables').json()['totals'],{'PKR':'1053.00'})

    def test_archive_restore_and_all_record_exports(self):
        address = self.create('address','Factory address',{'supplier_id':self.supplier['id'],'address_line':'Example Road','city':'Test City','country':'Pakistan'})
        contact = self.create('contact','=FORMULA()',{'supplier_id':self.supplier['id'],'email':'person@example.test'})
        archived = self.action(address,'archive')
        self.assertEqual(self.call('GET','/records/address').json()['total'],0)
        self.assertEqual(self.call('GET','/records/address',archived=True).json()['total'],1)
        self.action(archived,'restore')
        order = self.order()
        self.invoice(self.receipt(order))
        for kind in CATALOG:
            response = self.call('GET','/records/'+kind,export=True)
            self.assertEqual(response.status_code,200,response.text)
            self.assertIn('text/csv',response.headers['content-type'])
        exported=self.call('GET','/records/contact',export=True).text
        self.assertIn("'=FORMULA()",exported)

    def test_quantity_boolean_bad_links_and_money_limits(self):
        for qty in [True,'999999999999999','999999999.1234567']:
            r=self.call('POST','/records/material-request',{'title':'Invalid','data':self.common(),'items':[self.line(qty)]})
            self.assertEqual(r.status_code,422,r.text)
        r=self.call('POST','/records/request-for-quotation',{'title':'Invalid suppliers','data':self.common(supplier_ids=[{}]),'items':[self.line()]})
        self.assertEqual(r.status_code,422,r.text)
        r=self.call('POST','/records/material-request',{'title':'Excess value','data':self.common(),'items':[self.line('999999999','999999999')]})
        self.assertEqual(r.status_code,422,r.text)
        order=self.order()
        receipt=self.action(order,'convert',target='purchase-receipt')
        self.save(self.warehouse,data={'disabled':True})
        self.action(receipt,expected=422)

    def test_request_quantity_is_shared_across_supplier_quotes(self):
        mr=self.action(self.create('material-request',data=self.common(),items=[self.line()]))
        rfq=self.action(mr,'convert',target='request-for-quotation')
        other=self.create('supplier','Alternative supplier',{'supplier_type':'Company'})
        rfq=self.action(self.save(rfq,data={'supplier_ids':[self.supplier['id'],other['id']]}))
        quotes=[]
        for supplier in [self.supplier,other]:
            quote=self.action(rfq,'convert',target='supplier-quotation')
            quotes.append(self.action(self.save(quote,data={'supplier_id':supplier['id']})))
        self.action(self.action(quotes[0],'convert',target='purchase-order'))
        self.action(quotes[1],'convert',target='purchase-order',expected=409)
        self.assertEqual(self.fresh(mr)['status'],'Ordered')
        self.assertEqual(self.call('GET','/summary').json()['pipeline']['request-for-quotation'],0)

    def test_submitted_party_and_item_names_are_snapshotted(self):
        order=self.order()
        self.save(self.supplier,title='Renamed supplier')
        self.save(self.item,title='Renamed material')
        self.save(self.warehouse,title='Renamed warehouse')
        saved=self.fresh(order)
        self.assertEqual(saved['supplier_name'],'Test supplier')
        self.assertEqual(saved['items'][0]['item_name'],'Steel')
        self.assertEqual(saved['items'][0]['warehouse_name'],'Stores')
        converted=self.action(order,'convert',target='purchase-receipt')
        self.assertNotIn('_snapshot',converted['data'])
        receipt=self.action(converted)
        self.assertEqual(receipt['supplier_name'],'Renamed supplier')

    def upload(self, row, data=b'%PDF-1.4\nTest invoice\n%%EOF', filename='invoice.pdf', content_type='application/pdf'):
        return self.client.post(f'/api/buying/record/{row["id"]}/attachments',params={'company':self.company},content=data,
            headers={'Authorization':'Bearer '+self.token,'X-Record-Version':str(row['version']),
                'X-File-Name':filename,'Content-Type':content_type})

    def test_supporting_files_are_private_scoped_audited_and_deduplicated(self):
        order=self.order()
        response=self.upload(order)
        self.assertEqual(response.status_code,201,response.text)
        attachment=response.json()
        self.assertNotIn('storage_key',attachment)
        detail=self.call('GET',f'/record/{order["id"]}').json()
        self.assertEqual(detail['attachments'][0]['filename'],'invoice.pdf')
        self.assertEqual(detail['record']['grand_total'],order['grand_total'])
        self.assertGreater(detail['record']['version'],order['version'])
        self.assertEqual(detail['events'][0]['action'],'Attached file: invoice.pdf')
        path=f'/attachment/{attachment["id"]}/download'
        downloaded=self.call('GET',path)
        self.assertEqual(downloaded.status_code,200)
        self.assertTrue(downloaded.content.startswith(b'%PDF-'))
        self.assertEqual(downloaded.headers['x-content-type-options'],'nosniff')
        self.assertEqual(self.call('GET',path,company='Company B').status_code,404)
        self.assertEqual(self.call('GET',path,token=self.employee_token).status_code,403)
        self.assertEqual(self.client.get('/api/buying'+path,params={'company':self.company}).status_code,401)
        self.assertEqual(self.upload(detail['record']).status_code,409)
        self.assertEqual(len(list(storage.STORAGE_ROOT.iterdir())),1)
        self.assertEqual(self.upload(order,data=b'%PDF-1.4\nOther\n%%EOF').status_code,409)

    def test_supporting_file_validation_and_cancelled_document_guard(self):
        order=self.order()
        self.assertEqual(self.upload(order,data=b'not a pdf').status_code,415)
        self.assertEqual(self.upload(order,filename='invoice.exe').status_code,415)
        self.assertEqual(self.upload(order,content_type='text/html').status_code,415)
        with patch.object(storage,'MAX_BYTES',10):
            self.assertEqual(self.upload(order).status_code,413)
        self.assertEqual(list(storage.STORAGE_ROOT.iterdir()),[])
        order=self.action(order,'cancel',reason='No longer required')
        self.assertEqual(self.upload(order).status_code,422)


if __name__ == '__main__':
    unittest.main()

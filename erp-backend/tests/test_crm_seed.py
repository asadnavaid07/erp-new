"""CRM samples must respect CRM rules and preserve existing business data."""
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import create_engine,event,func,select
from sqlalchemy.orm import Session

from app.crm import api
from app.crm.catalog import CATALOG
from app.crm.models import CRMEmailIdentity,CRMEvent,CRMRecord,CRMSeedBatch
from app.crm.seed_demo import SampleBuilder,seed_database
from app.database import Base


class CRMSampleSeedTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.engine=create_engine(f'sqlite:///{Path(self.temp.name)/"crm-samples.db"}')
        @event.listens_for(self.engine,'connect')
        def foreign_keys(c,_):
            c.execute('PRAGMA foreign_keys=ON')
        Base.metadata.create_all(self.engine)
        with Session(self.engine,autoflush=False) as db:
            self.original=api.create_record('lead',api.RecordInput(title='Existing actual enquiry',data={'email':'existing@business.invalid'}),company='Test Company',db=db)
            self.settings=api.create_record('crm-settings',api.RecordInput(title='Existing CRM settings',data={'default_currency':'EUR','allow_duplicate_lead_emails':False}),company='Test Company',db=db)

    def tearDown(self):
        self.engine.dispose()
        self.temp.cleanup()

    def seed(self):
        return seed_database(self.engine,'Test Company',date(2026,11,6))

    def test_sample_records_populate_crm_sections_and_linked_workflows(self):
        result=self.seed()
        self.assertFalse(result['already_seeded'])
        self.assertEqual(set(result['counts']),set(CATALOG)-{'crm-settings','sms-settings'})
        self.assertTrue(all(r['title'].startswith('SAMPLE - ') for r in result['records'].values()))
        self.assertEqual(result['counts']['lead'],12)
        self.assertEqual(result['counts']['opportunity'],8)
        self.assertEqual(result['counts']['customer'],6)
        with Session(self.engine) as db:
            overview=api.summary(company='Test Company',as_of_date=date(2026,11,6),db=db)
            self.assertGreater(overview['counts']['overdue'],0)
            self.assertEqual(overview['counts']['deals'],6)
            self.assertEqual(set(overview['pipeline']),{'PKR','USD'})
            self.assertEqual(set(overview['outcomes']),{'In progress','Won','Lost'})
            self.assertTrue({'Open','Replied','On Hold','Resolved','Closed'}.issubset(overview['service_status']))
            for i in range(6):
                lead=db.get(CRMRecord,result['records'][f'lead-{i}']['id'])
                deal=db.get(CRMRecord,result['records'][f'deal-{i}']['id'])
                customer=db.get(CRMRecord,result['records'][f'customer-{i}']['id'])
                self.assertEqual(lead.status,'Opportunity')
                self.assertEqual(deal.party_id,lead.id)
                self.assertEqual(customer.party_id,lead.id)
            self.assertEqual(db.connection().exec_driver_sql('PRAGMA foreign_key_check').all(),[])
            for r in db.scalars(select(CRMRecord).where(CRMRecord.title.like('SAMPLE - %'))).all():
                for key in ('email','subscribers','recipients'):
                    value=r.data.get(key,'')
                    if '@' in value:
                        self.assertTrue(all(address.endswith('.invalid') for address in value.splitlines()))
            self.assertEqual(db.scalar(select(func.count()).select_from(CRMSeedBatch)),1)

    def test_repeated_seed_keeps_user_edits_and_does_not_duplicate(self):
        first=self.seed()
        row_id=first['records']['new-lead-0']['id']
        with Session(self.engine) as db:
            count=db.scalar(select(func.count()).select_from(CRMRecord))
            row=db.get(CRMRecord,row_id)
            row.next_action='User edited this follow-up'
            db.commit()
        second=self.seed()
        self.assertTrue(second['already_seeded'])
        self.assertEqual(first['records'],second['records'])
        with Session(self.engine) as db:
            self.assertEqual(db.scalar(select(func.count()).select_from(CRMRecord)),count)
            self.assertEqual(db.get(CRMRecord,row_id).next_action,'User edited this follow-up')
            self.assertEqual(db.get(CRMRecord,self.original['id']).title,'Existing actual enquiry')
            self.assertEqual(db.get(CRMRecord,self.settings['id']).data,self.settings['data'])

    def test_late_failure_rolls_back_every_created_record_identity_and_event(self):
        with Session(self.engine) as db:
            counts={model.__tablename__:db.scalar(select(func.count()).select_from(model)) for model in [CRMRecord,CRMEvent,CRMEmailIdentity]}
        with patch.object(SampleBuilder,'manifest',side_effect=RuntimeError('Simulated final import failure')):
            with self.assertRaisesRegex(RuntimeError,'final import'):
                self.seed()
        with Session(self.engine) as db:
            for model in [CRMRecord,CRMEvent,CRMEmailIdentity]:
                self.assertEqual(db.scalar(select(func.count()).select_from(model)),counts[model.__tablename__])
            self.assertEqual(db.scalar(select(func.count()).select_from(CRMSeedBatch)),0)

    def test_second_company_gets_a_separate_batch_and_invalid_company_is_rejected(self):
        first=self.seed()
        second=seed_database(self.engine,'Other Company',date(2026,11,6))
        self.assertEqual(first['counts'],second['counts'])
        self.assertTrue({r['id'] for r in first['records'].values()}.isdisjoint({r['id'] for r in second['records'].values()}))
        for company in ['', '__site__']:
            with self.assertRaises(ValueError):
                seed_database(self.engine,company,date(2026,11,6))


if __name__=='__main__':
    unittest.main()

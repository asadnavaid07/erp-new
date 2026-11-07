"""A sample import must be complete, repeatable, and atomic in the real SQLite engine."""
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session

from app.buying.catalog import CATALOG, REPORTS
from app.buying.models import BuyingEvent, BuyingPosting, BuyingRecord, BuyingSeedBatch
from app.buying.reports import report
from app.buying.seed_demo import SampleBuilder, seed_database
from app.database import Base
from app.models.security import Role, User


class BuyingSampleSeedTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.engine=create_engine(f'sqlite:///{Path(self.temp.name)/"samples.db"}')
        @event.listens_for(self.engine,'connect')
        def foreign_keys(c,_):
            c.execute('PRAGMA foreign_keys=ON')
        Base.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            db.add(User(username='test-seed-cfo',email='seed@example.invalid',password_hash='never used',is_active=True,roles=[Role(name='CFO')]))
            db.add(BuyingRecord(company='Test Company',kind='item-group',identity='existing actual materials',title='Existing Actual Materials',data={}))
            db.commit()

    def tearDown(self):
        self.engine.dispose()
        self.temp.cleanup()

    def seed(self):
        return seed_database(self.engine,'Test Company','test-seed-cfo',date(2026,11,6))

    def test_complete_batch_uses_business_rules_and_populates_every_report(self):
        result=self.seed()
        self.assertFalse(result['already_seeded'])
        self.assertEqual(set(result['counts']),set(CATALOG)-{'settings'})
        self.assertEqual(result['counts']['supplier'],4)
        self.assertEqual(result['counts']['item'],12)
        statuses={r['status'] for r in result['records'].values()}
        self.assertTrue({'Draft','On Hold','Cancelled','Completed','Overdue','Unpaid'}.issubset(statuses))
        with Session(self.engine) as db:
            self.assertEqual(db.scalar(select(func.count()).select_from(BuyingSeedBatch)),1)
            for name in REPORTS:
                with self.subTest(report=name):
                    self.assertTrue(report(db,'Test Company',name)['rows'],name)
            postings=db.scalars(select(BuyingPosting)).all()
            self.assertEqual(sum(p.debit for p in postings),sum(p.credit for p in postings))
            self.assertGreater(len(postings),0)
            self.assertGreater(db.scalar(select(func.count()).select_from(BuyingEvent)),0)
            self.assertEqual(db.scalar(select(func.count()).select_from(User)),1)
            self.assertEqual(db.connection().exec_driver_sql('PRAGMA foreign_key_check').all(),[])

    def test_second_run_preserves_records_and_user_edits_without_duplicates(self):
        first=self.seed()
        item_id=first['records']['cotton']['id']
        with Session(self.engine) as db:
            count=db.scalar(select(func.count()).select_from(BuyingRecord))
            row=db.get(BuyingRecord,item_id)
            row.title='SAMPLE - User edited cotton description'
            db.commit()
        second=self.seed()
        self.assertTrue(second['already_seeded'])
        self.assertEqual(second['records'],first['records'])
        with Session(self.engine) as db:
            self.assertEqual(db.scalar(select(func.count()).select_from(BuyingRecord)),count)
            self.assertEqual(db.get(BuyingRecord,item_id).title,'SAMPLE - User edited cotton description')
            self.assertEqual(db.get(BuyingRecord,1).title,'Existing Actual Materials')

    def test_late_failure_rolls_back_all_nested_api_commits(self):
        with patch.object(SampleBuilder,'manifest',side_effect=RuntimeError('Simulated final-stage failure')):
            with self.assertRaisesRegex(RuntimeError,'final-stage'):
                self.seed()
        with Session(self.engine) as db:
            self.assertEqual(db.scalar(select(func.count()).select_from(BuyingRecord)),1)
            self.assertEqual(db.scalar(select(func.count()).select_from(BuyingPosting)),0)
            self.assertEqual(db.scalar(select(func.count()).select_from(BuyingEvent)),0)
            self.assertEqual(db.scalar(select(func.count()).select_from(BuyingSeedBatch)),0)
        self.assertFalse(self.seed()['already_seeded'])

    def test_unknown_actor_and_company_do_not_create_data(self):
        for company,actor in [('Test Company','missing-user'),('__site__','test-seed-cfo')]:
            with self.assertRaises(ValueError):
                seed_database(self.engine,company,actor,date(2026,11,6))
        with Session(self.engine) as db:
            self.assertEqual(db.scalar(select(func.count()).select_from(BuyingRecord)),1)


if __name__=='__main__':
    unittest.main()

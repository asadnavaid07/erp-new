import unittest
from datetime import date, datetime, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import app.migrations as migrations

# Keep integration tests isolated from local database files
migrations.migrate_and_seed = lambda: None

from app.main import app
from app.database import Base, get_db
from app.models.hr import (
    HrAttendanceRecord,
    HrEmployee,
    HrLeaveRequest,
    HrPayrollEntry,
    HrPayrollPeriod,
    HrPayrollRun,
    HrSalaryAdvance,
)
from app.models.security import Role, User
from app.security import hash_password
from app.services.payroll_engine import (
    calculate_fbr_income_tax,
    calculate_single_employee_payroll,
    generate_monthly_payroll_run,
)


class HrPayrollEngineApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )

        @event.listens_for(self.engine, "connect")
        def enable_foreign_keys(connection, _record):
            connection.execute("PRAGMA foreign_keys=ON")

        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, expire_on_commit=False)

        employee_role = Role(name="EMPLOYEE")
        hr_role = Role(name="HR_OFFICER")
        cfo_role = Role(name="CFO")

        self.employee = User(
            username="tariq_khan",
            email="tariq.khan@arg.com",
            password_hash=hash_password("EmpSecure123!"),
            is_active=True,
            roles=[employee_role],
        )
        self.hr_officer = User(
            username="amina_sheikh",
            email="amina.sheikh@arg.com",
            password_hash=hash_password("HrSecure123!"),
            is_active=True,
            roles=[hr_role],
        )
        self.cfo = User(
            username="farhan_zaidi",
            email="farhan.zaidi@arg.com",
            password_hash=hash_password("CfoSecure123!"),
            is_active=True,
            roles=[cfo_role],
        )
        self.db.add_all([employee_role, hr_role, cfo_role, self.employee, self.hr_officer, self.cfo])
        self.db.commit()

        # Seed employee master
        self.emp = HrEmployee(
            employee_code="ARG-EMP-0101",
            name="Tariq Khan",
            email="tariq.khan@arg.com",
            phone="+92 300 1234567",
            department="Manufacturing",
            designation="Senior Specialist",
            joining_date="2021-03-15",
            status="Active",
            employment_type="Full Time",
            base_salary=Decimal("150000.00"),
            bank_name="Meezan Bank Limited",
            iban="PK45MEZN0001029384756102",
            user_id=self.employee.id,
        )
        self.db.add(self.emp)
        self.db.commit()

        def override_get_db():
            db = Session(self.engine, expire_on_commit=False)
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)
        self.hr_token = self._login("amina_sheikh", "HrSecure123!")
        self.employee_token = self._login("tariq_khan", "EmpSecure123!")
        self.cfo_token = self._login("farhan_zaidi", "CfoSecure123!")

    def tearDown(self):
        app.dependency_overrides.clear()
        self.client.close()
        self.db.close()
        self.engine.dispose()

    def _login(self, username, password):
        response = self.client.post("/api/auth/login", json={"username_or_email": username, "password": password})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["access_token"]

    @staticmethod
    def _auth(token):
        return {"Authorization": f"Bearer {token}"}

    def test_fbr_income_tax_brackets(self):
        # 1. Under 600,000 -> 0 tax
        annual, monthly = calculate_fbr_income_tax(Decimal("500000.00"))
        self.assertEqual(annual, Decimal("0.00"))
        self.assertEqual(monthly, Decimal("0.00"))

        # 2. 900,000 -> 5% on 300,000 = 15,000 annual
        annual, monthly = calculate_fbr_income_tax(Decimal("900000.00"))
        self.assertEqual(annual, Decimal("15000.00"))
        self.assertEqual(monthly, Decimal("1250.00"))

        # 3. 1,800,000 -> 30,000 + 15% on 600,000 = 120,000 annual
        annual, monthly = calculate_fbr_income_tax(Decimal("1800000.00"))
        self.assertEqual(annual, Decimal("120000.00"))
        self.assertEqual(monthly, Decimal("10000.00"))

    def test_payroll_calculation_math_balances(self):
        calc = calculate_single_employee_payroll(self.db, self.emp, "November", 2026)
        # Gross salary = basic (60%) + hra (20%) + conveyance (10%) + medical (10%)
        # 90000 + 30000 + 15000 + 15000 = 150000
        self.assertEqual(calc["gross_salary"], Decimal("150000.00"))
        self.assertEqual(calc["basic_salary"], Decimal("90000.00"))
        self.assertEqual(calc["hra"], Decimal("30000.00"))

        # Net salary = Gross - Total Deductions
        expected_net = calc["gross_salary"] - calc["total_deductions"]
        self.assertEqual(calc["net_salary"], expected_net)
        self.assertTrue(calc["net_salary"] > 0)

    def test_attendance_and_unpaid_leave_deductions(self):
        # Add 3 days of approved unpaid leave
        unpaid_leave = HrLeaveRequest(
            employee_id=self.employee.id,
            employee_name="Tariq Khan",
            department="Manufacturing",
            leave_type="Unpaid Leave",
            start_date=date(2026, 11, 10),
            end_date=date(2026, 11, 12),
            total_days=Decimal("3.00"),
            reason="Family emergency",
            status="Approved",
        )
        self.db.add(unpaid_leave)
        self.db.commit()

        calc = calculate_single_employee_payroll(self.db, self.emp, "November", 2026)
        # Daily rate = 150,000 / 30 = 5,000
        # 3 days unpaid = 15,000 deduction
        self.assertEqual(calc["unpaid_leave_days"], Decimal("3.00"))
        self.assertEqual(calc["unpaid_leave_deduction"], Decimal("15000.00"))
        self.assertEqual(calc["payable_days"], Decimal("27.00"))

    def test_generate_and_approve_payroll_run_api(self):
        # 1. HR generates payroll
        res = self.client.post(
            "/api/hr/payroll/generate",
            json={"month": "November", "year": 2026, "department": "All"},
            headers=self._auth(self.hr_token),
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertTrue(data["ok"])
        self.assertEqual(data["total_employees"], 1)
        self.assertTrue(data["total_net"] > 0)
        run_id = data["run_id"]

        # 2. List slips
        slips_res = self.client.get(
            "/api/hr/payroll/slips?month=November&year=2026",
            headers=self._auth(self.hr_token),
        )
        self.assertEqual(slips_res.status_code, 200)
        slips = slips_res.json()
        self.assertEqual(len(slips), 1)
        self.assertEqual(slips[0]["employeeName"], "Tariq Khan")

        # 3. Approve payroll run
        app_res = self.client.post(
            f"/api/hr/payroll/runs/{run_id}/approve",
            headers=self._auth(self.hr_token),
        )
        self.assertEqual(app_res.status_code, 200)
        self.assertEqual(app_res.json()["status"], "Approved")

        # 4. Disburse payroll run
        dis_res = self.client.post(
            f"/api/hr/payroll/runs/{run_id}/disburse",
            headers=self._auth(self.hr_token),
        )
        self.assertEqual(dis_res.status_code, 200)
        self.assertEqual(dis_res.json()["status"], "Paid")


if __name__ == "__main__":
    unittest.main()

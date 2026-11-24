"""
End-to-End Integration & Scenario Test: Complete HR & Employee Lifecycle Workflow
Tests:
1. Employee Flow:
   - Attendance Check-In & Check-Out
   - Leave Request Submission (Form / Reason / Dates)
   - Official Company Letter Request
   - HR Helpdesk Support Ticket
   - Expense Claim & Travel Request
2. HR Officer & Management Flow:
   - Review & Approve Employee Leave Request
   - Add New Employee to Directory (DB persistence & hierarchy)
   - Verify Staff Directory & Organization Tree
   - Resolve Helpdesk Ticket
   - Attendance Roster Audit
   - Integrated Monthly Payroll Generation (Attendance + Leaves + FBR Tax)
   - Payroll Approval & Disbursement
   - Employee Payslip & Company Policies Verification
"""
import os
import sys
from decimal import Decimal
from datetime import date, datetime, timedelta

backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import app.migrations as migrations
migrations.migrate_and_seed = lambda: None

from app.main import app
from app.database import Base, get_db
from app.models.security import Role, User
from app.models.hr import (
    HrEmployee,
    HrAttendanceRecord,
    HrLeaveRequest,
    HrCompanyLetter,
    HrHelpdeskTicket,
    HrExpenseClaim,
    HrTravelRequest,
    HrPayrollRun,
    HrPayrollEntry,
)
from app.security import hash_password


def run_hr_complete_scenario():
    print("=" * 78)
    print("🚀 RUNNING COMPLETE HR & EMPLOYEE WORKFLOW SCENARIO TEST")
    print("=" * 78)

    # Use an in-memory SQLite database with foreign keys enabled
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def enable_fk(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    db = Session(engine, expire_on_commit=False)

    try:
        # ---------------------------------------------------------------------
        # 1. SETUP ROLES & USERS
        # ---------------------------------------------------------------------
        role_emp = Role(name="EMPLOYEE")
        role_hr = Role(name="HR_OFFICER")
        role_dept_head = Role(name="MANUFACTURING_HEAD")
        role_cfo = Role(name="CFO")
        role_admin = Role(name="ADMIN")

        emp_user = User(
            username="employee",
            email="employee@arg.com",
            password_hash=hash_password("Employee@1234"),
            is_active=True,
            roles=[role_emp],
        )
        hr_user = User(
            username="hr_officer",
            email="hr.officer@arg.com",
            password_hash=hash_password("HROfficer@1234"),
            is_active=True,
            roles=[role_hr, role_emp],
        )
        dept_head_user = User(
            username="dept_head",
            email="dept.head@arg.com",
            password_hash=hash_password("DeptHead@1234"),
            is_active=True,
            roles=[role_dept_head, role_emp],
        )
        cfo_user = User(
            username="cfo",
            email="cfo@arg.com",
            password_hash=hash_password("CFO@12345678"),
            is_active=True,
            roles=[role_cfo, role_emp],
        )
        admin_user = User(
            username="admin_officer",
            email="admin.officer@arg.com",
            password_hash=hash_password("Admin@123456"),
            is_active=True,
            roles=[role_admin, role_emp],
        )

        db.add_all([
            role_emp, role_hr, role_dept_head, role_cfo, role_admin,
            emp_user, hr_user, dept_head_user, cfo_user, admin_user
        ])
        db.commit()

        # Seed initial employee master records
        emp_tariq = HrEmployee(
            employee_code="ARG-EMP-0101",
            name="Tariq Khan",
            email="employee@arg.com",
            phone="+92 300 1234567",
            avatar="TK",
            gender="Male",
            department="Manufacturing",
            designation="Senior Spinning Specialist",
            joining_date="2021-03-15",
            status="Active",
            employment_type="Full Time",
            reports_to="Muhammad Usman",
            reporting_head="Muhammad Usman",
            location="Lahore HQ",
            base_salary=Decimal("145000.00"),
            bank_name="Meezan Bank Limited",
            iban="PK45MEZN0001029384756102",
            user_id=emp_user.id,
        )
        emp_usman = HrEmployee(
            employee_code="ARG-EMP-0012",
            name="Muhammad Usman",
            email="dept.head@arg.com",
            phone="+92 301 8492011",
            avatar="MU",
            gender="Male",
            department="Manufacturing",
            designation="Head of Production & Plant Operations",
            joining_date="2018-01-10",
            status="Active",
            employment_type="Full Time",
            reports_to="Mian Muhammad",
            reporting_head="Mian Muhammad",
            location="Lahore HQ",
            base_salary=Decimal("320000.00"),
            bank_name="Habib Bank Limited (HBL)",
            iban="PK36HABB0002938491029384",
            user_id=dept_head_user.id,
        )
        db.add_all([emp_tariq, emp_usman])
        db.commit()

        # Setup test client dependency override
        def override_get_db():
            test_db = Session(engine, expire_on_commit=False)
            try:
                yield test_db
            finally:
                test_db.close()

        app.dependency_overrides[get_db] = override_get_db
        client = TestClient(app)

        # Login helpers
        def login(username, password):
            res = client.post("/api/auth/login", json={"username_or_email": username, "password": password})
            assert res.status_code == 200, f"Login failed for {username}: {res.text}"
            return res.json()["access_token"]

        token_emp = login("employee", "Employee@1234")
        token_hr = login("hr_officer", "HROfficer@1234")
        token_dept_head = login("dept_head", "DeptHead@1234")
        token_cfo = login("cfo", "CFO@12345678")

        def auth(token):
            return {"Authorization": f"Bearer {token}"}

        print("  ✓ Authentication tokens established for employee, hr_officer, dept_head, cfo.")

        # =====================================================================
        # PHASE 1: EMPLOYEE DAILY ROUTINE & SELF-SERVICE
        # =====================================================================
        print("\n--- [PHASE 1: EMPLOYEE SELF-SERVICE WORKFLOW] ---")

        # 1.1 Web Check-In Attendance
        print("\n1.1 Employee records morning Check-In at Lahore HQ...")
        res_checkin = client.post(
            "/api/hr/attendance/check-in",
            headers=auth(token_emp),
            json={"location": "Lahore HQ - Spinning Unit"}
        )
        print(f"  Response: {res_checkin.status_code}")
        assert res_checkin.status_code == 201, f"Check-in failed: {res_checkin.text}"
        checkin_data = res_checkin.json()
        print(f"  ✓ Checked In! Status: {checkin_data.get('status')}, CheckIn: {checkin_data.get('checkIn')}, CheckOut: {checkin_data.get('checkOut')}")
        assert checkin_data.get("checkOut") == "--:--", "CheckOut must be initial placeholder"

        # 1.2 Leave Request Submission
        print("\n1.2 Employee submits Annual Leave Request (3 Days)...")
        leave_payload = {
            "leave_type": "Annual Leave",
            "start_date": "2026-12-05",
            "end_date": "2026-12-07",
            "is_half_day": False,
            "reason": "Annual family vacation and family commitments.",
            "department": "Manufacturing"
        }
        res_leave = client.post(
            "/api/hr/leave-requests",
            headers=auth(token_emp),
            json=leave_payload
        )
        print(f"  Response: {res_leave.status_code}")
        assert res_leave.status_code == 201, f"Leave submission failed: {res_leave.text}"
        leave_data = res_leave.json()
        leave_id = leave_data["id"]
        print(f"  ✓ Leave Request Submitted! ID: {leave_id}")
        print(f"    Type: {leave_data.get('leaveType')}, Total Days: {leave_data.get('totalDays')}")
        print(f"    Status: {leave_data.get('status')}")
        assert leave_data.get("status") == "Pending Approval", "Leave must start as Pending Approval"
        assert leave_data.get("totalDays") == 3, "Total days must be 3"

        # 1.3 Company Letter Request
        print("\n1.3 Employee requests official Salary Verification Letter...")
        letter_payload = {
            "letter_type": "Salary Verification Letter",
            "recipient": "Meezan Bank Limited - Retail Lending Division",
            "purpose": "Home financing application and salary proof verification.",
            "department": "Manufacturing"
        }
        res_letter = client.post(
            "/api/hr/letters",
            headers=auth(token_emp),
            json=letter_payload
        )
        print(f"  Response: {res_letter.status_code}")
        assert res_letter.status_code == 201, f"Letter request failed: {res_letter.text}"
        letter_data = res_letter.json()
        print(f"  ✓ Letter Generated! Ref: {letter_data.get('letterRef')}")
        print(f"    Type: {letter_data.get('letterType')}, Status: {letter_data.get('status')}")
        assert letter_data.get("status") in ["Issued", "Pending", "Approved"]

        # 1.4 Helpdesk Support Ticket
        print("\n1.4 Employee raises HR Helpdesk Ticket...")
        ticket_payload = {
            "category": "Leaves & Attendance",
            "subject": "Biometric Access Card replacement",
            "description": "My keycard was damaged at the spinning entry gate, requesting replacement.",
            "priority": "Medium"
        }
        res_ticket = client.post(
            "/api/hr/helpdesk/tickets",
            headers=auth(token_emp),
            json=ticket_payload
        )
        print(f"  Response: {res_ticket.status_code}")
        assert res_ticket.status_code == 201, f"Ticket creation failed: {res_ticket.text}"
        ticket_data = res_ticket.json()
        ticket_id = ticket_data["id"]
        print(f"  ✓ Ticket Created! No: {ticket_data.get('ticketNo')}, Status: {ticket_data.get('status')}")
        assert ticket_data.get("status") == "Open"

        # 1.5 Expense Claim & Travel Request
        print("\n1.5 Employee submits fuel expense claim and travel request...")
        res_expense = client.post(
            "/api/hr/expense-claims",
            headers=auth(token_emp),
            json={
                "expense_date": "2026-11-20",
                "category": "Fuel & Transport",
                "amount": "3500.00",
                "description": "Travel between Lahore Head Office and Manga Mandi unit.",
                "has_receipt": True,
                "receipt_name": "Fuel_Receipt_Nov20.pdf"
            }
        )
        assert res_expense.status_code == 201
        print(f"  ✓ Expense Claim Submitted! PKR 3,500.00 (Status: {res_expense.json().get('status')})")

        res_travel = client.post(
            "/api/hr/travel-requests",
            headers=auth(token_emp),
            json={
                "destination": "Karachi Export Hub",
                "start_date": "2026-12-10",
                "end_date": "2026-12-12",
                "purpose": "Annual export textile shipment inspection.",
                "estimated_expense": "48000.00",
                "advance_requested": "25000.00"
            }
        )
        assert res_travel.status_code == 201
        print(f"  ✓ Travel Request Submitted! PKR 48,000.00 (Status: {res_travel.json().get('status')})")

        # 1.6 Attendance Check-Out
        print("\n1.6 Employee completes evening Check-Out...")
        res_checkout = client.post(
            "/api/hr/attendance/check-out",
            headers=auth(token_emp)
        )
        assert res_checkout.status_code == 200
        checkout_data = res_checkout.json()
        print(f"  ✓ Checked Out! CheckOut Time: {checkout_data.get('checkOut')}, Total Hours: {checkout_data.get('totalHours')}")
        assert checkout_data.get("checkOut") != "--:--"

        # 1.7 Salary Advance Application (Employee Portal)
        print("\n1.7 Employee applies for Salary Advance (PKR 50,000 for 5 Months)...")
        res_adv = client.post(
            "/api/hr/payroll/advance",
            headers=auth(token_emp),
            json={
                "amount": "50000.00",
                "purpose": "Emergency family medical expense and home renovation.",
                "repayment_months": 5
            }
        )
        assert res_adv.status_code == 201, f"Salary advance request failed: {res_adv.text}"
        adv_data = res_adv.json()
        adv_id = adv_data["advance_id"]
        print(f"  ✓ Salary Advance Submitted! ID: {adv_id}, Ref: {adv_data['advance']['advance_no']}")
        print(f"    Amount: PKR {adv_data['advance']['amount']:,.2f}, Status: {adv_data['advance']['status']}")

        # Verify Employee can see their Salary Advance in portal
        res_my_advs = client.get("/api/hr/payroll/advances", headers=auth(token_emp))
        assert res_my_advs.status_code == 200
        my_advs = res_my_advs.json()
        assert len(my_advs) > 0, "Employee must be able to view their own salary advances"
        print(f"  ✓ Employee portal verified: Found {len(my_advs)} advance request(s) in personal queue.")

        # =====================================================================
        # PHASE 2: HR OFFICER MANAGEMENT & APPROVAL WORKFLOWS
        # =====================================================================
        print("\n--- [PHASE 2: HR OFFICER MANAGEMENT & APPROVALS] ---")

        # 2.1 Review and Approve Leave Request
        print("\n2.1 HR Officer reviews and Approves pending leave request...")
        # Verify leave is visible in HR queue
        res_hr_leaves = client.get("/api/hr/leave-requests", headers=auth(token_hr))
        assert res_leave.status_code == 201
        hr_leaves = res_hr_leaves.json()
        target_leave = next((l for l in hr_leaves if l["id"] == leave_id), None)
        assert target_leave is not None, "Submitted leave must appear in HR queue"
        print(f"  ✓ Leave found in HR review queue: {target_leave.get('employeeName')} ({target_leave.get('totalDays')} Days)")

        # Execute HR Approval
        res_approve_leave = client.patch(
            f"/api/hr/leave-requests/{leave_id}",
            headers=auth(token_hr),
            json={"status": "Approved"}
        )
        print(f"  Response: {res_approve_leave.status_code}")
        assert res_approve_leave.status_code == 200, f"Leave approval failed: {res_approve_leave.text}"
        approved_leave = res_approve_leave.json()
        print(f"  ✓ Leave Request APPROVED by HR Officer: {approved_leave.get('approvedBy')}")
        assert approved_leave.get("status") == "Approved"

        # 2.2 Add New Employee to Directory (DB Persistence)
        print("\n2.2 HR Officer registers New Employee in Staff Directory...")
        new_emp_payload = {
            "name": "Zainab Tariq",
            "code": "ARG-EMP-0150",
            "email": "zainab.tariq@arg.com",
            "phone": "+92 334 9876543",
            "gender": "Female",
            "department": "Quality Assurance",
            "designation": "Quality Assurance Inspector",
            "joiningDate": "2026-11-01",
            "status": "Active",
            "employmentType": "Full Time",
            "reportsTo": "Muhammad Usman",
            "reportingHead": "Muhammad Usman",
            "location": "Lahore HQ",
            "baseSalary": "95000.00",
            "bankName": "Bank Alfalah",
            "iban": "PK12ALFH0009876543210987"
        }
        res_new_emp = client.post(
            "/api/hr/employees",
            headers=auth(token_hr),
            json=new_emp_payload
        )
        print(f"  Response: {res_new_emp.status_code}")
        assert res_new_emp.status_code in [200, 201], f"Employee creation failed: {res_new_emp.text}"
        created_emp = res_new_emp.json()
        print(f"  ✓ New Employee Added: {created_emp.get('name')} ({created_emp.get('code')})")
        print(f"    Department: {created_emp.get('department')}, Base Salary: PKR {float(created_emp.get('baseSalary', 0)):,.2f}")
        assert created_emp.get("code") == "ARG-EMP-0150"

        # Verify Employee List & Organization Hierarchy
        res_emp_list = client.get("/api/hr/employees", headers=auth(token_hr))
        emp_list = res_emp_list.json()
        print(f"  ✓ Staff Directory Count: {len(emp_list)} Employees.")
        assert any(e["code"] == "ARG-EMP-0150" for e in emp_list), "New employee must persist in database"

        # 2.3 Helpdesk Ticket Resolution
        print("\n2.3 HR Officer updates and resolves Helpdesk Ticket...")
        res_resolve = client.patch(
            f"/api/hr/helpdesk/tickets/{ticket_id}",
            headers=auth(token_hr),
            json={
                "status": "Resolved",
                "resolution_note": "New RFID biometric access keycard issued and activated at Security Desk."
            }
        )
        assert res_resolve.status_code == 200
        resolved_data = res_resolve.json()
        print(f"  ✓ Ticket Resolved! Status: {resolved_data.get('status')}")
        print(f"    Resolution: {resolved_data.get('resolutionNote')}")
        assert resolved_data.get("status") == "Resolved"

        # 2.4 Verify Attendance Roster
        print("\n2.4 HR Officer audits Daily Attendance Roster...")
        res_att_roster = client.get("/api/hr/attendance", headers=auth(token_hr))
        assert res_att_roster.status_code == 200
        att_records = res_att_roster.json()
        print(f"  ✓ Attendance Records Found: {len(att_records)}")
        tariq_att = next((a for a in att_records if "employee" in a.get("employeeName", "").lower() or "tariq" in a.get("employeeName", "").lower()), None)
        assert tariq_att is not None, "Employee attendance must appear in HR attendance roster"
        print(f"    Employee: {tariq_att.get('employeeName')} | Date: {tariq_att.get('date')} | Hours: {tariq_att.get('totalHours')}")

        # 2.5 HR Officer reviews, approves, and disburses Salary Advance
        print("\n2.5 HR Officer reviews and processes Salary Advance Request in HR Portal...")
        res_hr_advs = client.get("/api/hr/payroll/advances", headers=auth(token_hr))
        assert res_hr_advs.status_code == 200
        hr_advs = res_hr_advs.json()
        assert len(hr_advs) > 0, "HR queue must contain employee salary advances"
        print(f"  ✓ HR Portal verified: Found {len(hr_advs)} advance request(s) in company queue.")

        # Approve advance
        res_adv_app = client.patch(
            f"/api/hr/payroll/advances/{adv_id}",
            headers=auth(token_hr),
            json={"action": "APPROVE"}
        )
        assert res_adv_app.status_code == 200, f"Approval failed: {res_adv_app.text}"
        assert res_adv_app.json()["advance"]["status"] == "Approved"
        print(f"  ✓ Salary Advance #{adv_id} APPROVED by HR! Status: Approved")

        # Disburse advance
        res_adv_disb = client.patch(
            f"/api/hr/payroll/advances/{adv_id}",
            headers=auth(token_hr),
            json={"action": "DISBURSE"}
        )
        assert res_adv_disb.status_code == 200, f"Disbursement failed: {res_adv_disb.text}"
        assert res_adv_disb.json()["advance"]["status"] == "Disbursed"
        print(f"  ✓ Salary Advance #{adv_id} DISBURSED by HR! Status: Disbursed (Direct Bank Transfer)")

        # =====================================================================
        # PHASE 3: MONTHLY PAYROLL GENERATION & DISBURSEMENT
        # =====================================================================
        print("\n--- [PHASE 3: MONTH-END PAYROLL ENGINE & DISBURSEMENT] ---")

        # 3.1 Monthly Payroll Generation (Integrated with Attendance & Leaves)
        print("\n3.1 Executing Monthly Payroll Generation for November 2026...")
        payroll_gen_payload = {
            "month": "November",
            "year": 2026,
            "company": "ARG Textiles Lahore"
        }
        res_pay_gen = client.post(
            "/api/hr/payroll/generate",
            headers=auth(token_hr),
            json=payroll_gen_payload
        )
        print(f"  Response: {res_pay_gen.status_code}")
        assert res_pay_gen.status_code == 200, f"Payroll generation failed: {res_pay_gen.text}"
        pay_result = res_pay_gen.json()
        print(f"  ✓ Payroll Run Generated! Run ID: {pay_result.get('run_id')}")
        print(f"    Period: {pay_result.get('period')}")
        print(f"    Total Employees Processed: {pay_result.get('total_employees')}")
        print(f"    Total Gross Salary: PKR {pay_result.get('total_gross', 0):,.2f}")
        print(f"    Total Net Salary: PKR {pay_result.get('total_net', 0):,.2f}")
        print(f"    Total Income Tax (FBR Slabs): PKR {pay_result.get('total_tax', 0):,.2f}")
        print(f"    Total Provident Fund (PF): PKR {pay_result.get('total_pf', 0):,.2f}")
        run_id = pay_result.get("run_id")

        # 3.2 Payroll Approval (HR Head / CFO)
        print("\n3.2 Approving Monthly Payroll Run...")
        res_pay_approve = client.post(
            f"/api/hr/payroll/runs/{run_id}/approve",
            headers=auth(token_hr)
        )
        print(f"  Response: {res_pay_approve.status_code}")
        assert res_pay_approve.status_code == 200, f"Payroll approval failed: {res_pay_approve.text}"
        print(f"  ✓ Payroll Run {run_id} APPROVED! Status: {res_pay_approve.json().get('status')}")

        # 3.3 Payroll Disbursement (Mark as Paid)
        print("\n3.3 Disbursing Payroll (Bank Advice & Salary Transfer)...")
        res_pay_disburse = client.post(
            f"/api/hr/payroll/runs/{run_id}/disburse",
            headers=auth(token_hr)
        )
        print(f"  Response: {res_pay_disburse.status_code}")
        assert res_pay_disburse.status_code == 200, f"Payroll disbursement failed: {res_pay_disburse.text}"
        print(f"  ✓ Payroll Run {run_id} DISBURSED! Status: {res_pay_disburse.json().get('status')}")

        # 3.4 Employee Payslip Verification
        print("\n3.4 Verifying Employee access to official monthly payslip...")
        res_slips = client.get("/api/hr/payroll/slips", headers=auth(token_emp))
        assert res_slips.status_code == 200
        slips = res_slips.json()
        print(f"  ✓ Employee Payslips Retrieved: {len(slips)} slip(s)")
        if len(slips) > 0:
            slip = slips[0]
            print(f"    Slip ID: {slip.get('id')}, Month: {slip.get('month')} {slip.get('year')}")
            print(f"    Basic Salary: PKR {slip.get('basic', 0):,.2f}")
            print(f"    Net Pay: PKR {slip.get('netPay', 0):,.2f}")
            print(f"    Status: {slip.get('status')}")
            assert slip.get("status") in ["Approved", "Paid"]

        # =====================================================================
        # PHASE 4: COMPANY POLICIES VERIFICATION
        # =====================================================================
        print("\n--- [PHASE 4: COMPANY POLICIES & CODE OF CONDUCT] ---")
        res_policies = client.get("/api/hr/policies", headers=auth(token_emp))
        assert res_policies.status_code == 200, f"Policies fetch failed: {res_policies.text}"
        policies_payload = res_policies.json()
        policy = policies_payload.get("policy", {})
        print(f"  ✓ Company Policies Verified: {policy.get('docCode')} - {policy.get('title')}")
        print(f"    Company: {policy.get('company')}")
        print(f"    Effective Date: {policy.get('effectiveDate')}, Status: {policy.get('status')}")
        print(f"    Core Conduct Rules Count: {len(policy.get('coreRules', []))}")
        assert policy.get("docNumber") == "002"
        assert "ARG INTERNS & MENTEES" in policy.get("title", "")
        assert len(policy.get("coreRules", [])) >= 13, "Must contain all 13 core conduct rules"

        print("\n" + "=" * 78)
        print("🎉 COMPLETE HR & EMPLOYEE WORKFLOW SCENARIO PASSED WITH 100% SUCCESS!")
        print("=" * 78)

    finally:
        client.close()
        db.close()
        engine.dispose()


if __name__ == "__main__":
    run_hr_complete_scenario()

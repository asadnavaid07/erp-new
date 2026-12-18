"""
Seed script to create and update demo accounts for ARG ERP Strict RBAC:
Preserves all existing active accounts:
1. employee / Employee@1234
2. dept_head / DeptHead@1234
3. hr_officer / HROfficer@1234
4. admin_officer / Admin@123456
5. procurement / Procure@1234
6. cfo / CFO@12345678
7. ceo / CEO@12345678
8. stock_keeper / Stock@1234567
9. khizra / Khizra@123456

Adds one Department Head and one Department Employee for each department:
10. finance_emp / Finance@1234 (Finance Officer)
11. hr_emp / HREmp@1234 (HR Assistant)
12. buying_emp / Buying@1234 (Purchase Officer)
13. stock_head / StockHead@1234 (Warehouse Head)
14. mfg_emp / MfgEmp@1234 (Production Operator)
15. quality_head / Quality@1234 (QA Head)
16. quality_emp / QAEmp@1234 (QA Inspector)
17. sales_head / SalesHead@1234 (Sales Head)
18. sales_emp / SalesEmp@1234 (Sales Executive)
19. support_head / SupportHead@1234 (Support Head)
20. support_emp / SupportEmp@1234 (Support Agent)
"""
import sys
import os

backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.database import SessionLocal
from app.models.security import User, Role
from app.security import hash_password
from sqlalchemy import text


DEMO_USERS = [
    # 1. Executive & Admins (Preserved)
    {
        "username": "khizra",
        "email": "khizra@erp.com",
        "password": "Khizra@123456",
        "roles": ["CEO", "CFO", "ADMIN", "HR_OFFICER", "EMPLOYEE", "BUYING_HEAD", "MANUFACTURING_HEAD"]
    },
    {
        "username": "ceo",
        "email": "ceo@arg.com",
        "password": "CEO@12345678",
        "roles": ["CEO", "ADMIN"]
    },
    {
        "username": "admin_officer",
        "email": "admin.officer@arg.com",
        "password": "Admin@123456",
        "roles": ["ADMIN", "EMPLOYEE"]
    },

    # 2. Finance & Accounts (1 Head, 1 Employee)
    {
        "username": "cfo",
        "email": "cfo@arg.com",
        "password": "CFO@12345678",
        "roles": ["CFO", "FINANCE_HEAD", "EMPLOYEE"]
    },
    {
        "username": "finance_emp",
        "email": "finance.emp@arg.com",
        "password": "Finance@1234",
        "roles": ["FINANCE_EMPLOYEE", "EMPLOYEE"]
    },

    # 3. Human Resources (1 Head, 1 Employee)
    {
        "username": "hr_officer",
        "email": "hr.officer@arg.com",
        "password": "HROfficer@1234",
        "roles": ["HR_OFFICER", "EMPLOYEE"]
    },
    {
        "username": "hr_emp",
        "email": "hr.emp@arg.com",
        "password": "HREmp@123456",
        "roles": ["EMPLOYEE"]
    },

    # 4. Procurement & Purchasing (1 Head, 1 Employee)
    {
        "username": "procurement",
        "email": "procurement@arg.com",
        "password": "Procure@1234",
        "roles": ["BUYING_HEAD", "BUYING_EMPLOYEE", "EMPLOYEE"]
    },
    {
        "username": "buying_emp",
        "email": "buying.emp@arg.com",
        "password": "Buying@12345",
        "roles": ["BUYING_EMPLOYEE", "EMPLOYEE"]
    },

    # 5. Warehouse & Stock (1 Head, 1 Employee)
    {
        "username": "stock_head",
        "email": "stock.head@arg.com",
        "password": "StockHead@1234",
        "roles": ["STOCK_HEAD", "STOCK_EMPLOYEE", "EMPLOYEE"]
    },
    {
        "username": "stock_keeper",
        "email": "stock.keeper@arg.com",
        "password": "Stock@1234567",
        "roles": ["STOCK_EMPLOYEE", "EMPLOYEE"]
    },

    # 6. Manufacturing & Production (1 Head, 1 Employee)
    {
        "username": "dept_head",
        "email": "dept.head@arg.com",
        "password": "DeptHead@1234",
        "roles": ["MANUFACTURING_HEAD", "EMPLOYEE"]
    },
    {
        "username": "mfg_emp",
        "email": "mfg.emp@arg.com",
        "password": "MfgEmp@12345",
        "roles": ["MANUFACTURING_EMPLOYEE", "EMPLOYEE"]
    },

    # 7. Quality Control & Assurance (1 Head, 1 Employee)
    {
        "username": "quality_head",
        "email": "quality.head@arg.com",
        "password": "Quality@1234",
        "roles": ["MANUFACTURING_HEAD", "EMPLOYEE"]
    },
    {
        "username": "quality_emp",
        "email": "quality.emp@arg.com",
        "password": "QAEmp@123456",
        "roles": ["EMPLOYEE"]
    },

    # 8. Sales & Commercial / CRM (1 Head, 1 Employee)
    {
        "username": "sales_head",
        "email": "sales.head@arg.com",
        "password": "SalesHead@1234",
        "roles": ["SALES_HEAD", "SALES_EMPLOYEE", "EMPLOYEE"]
    },
    {
        "username": "sales_emp",
        "email": "sales.emp@arg.com",
        "password": "SalesEmp@1234",
        "roles": ["SALES_EMPLOYEE", "EMPLOYEE"]
    },

    # 9. Customer Support & Service (1 Head, 1 Employee)
    {
        "username": "support_head",
        "email": "support.head@arg.com",
        "password": "SupportHead@1234",
        "roles": ["SUPPORT_HEAD", "SUPPORT_EMPLOYEE", "EMPLOYEE"]
    },
    {
        "username": "support_emp",
        "email": "support.emp@arg.com",
        "password": "SupportEmp@1234",
        "roles": ["SUPPORT_EMPLOYEE", "EMPLOYEE"]
    },

    # 10. General Staff (Baseline)
    {
        "username": "employee",
        "email": "employee@arg.com",
        "password": "Employee@1234",
        "roles": ["EMPLOYEE"]
    }
]


def seed():
    print("=== Seeding / Updating Demo Accounts for ARG Strict RBAC ===")
    db = SessionLocal()
    try:
        # 1. Ensure required roles exist
        all_required_roles = set()
        for u in DEMO_USERS:
            all_required_roles.update(u["roles"])

        existing_roles = {r.name: r for r in db.query(Role).all()}
        for role_name in all_required_roles:
            if role_name not in existing_roles:
                new_role = Role(name=role_name)
                db.add(new_role)
                db.flush()
                existing_roles[role_name] = new_role
                print(f"[+] Created role: {role_name}")

        # 2. Upsert users and assign roles
        for user_data in DEMO_USERS:
            username = user_data["username"]
            user = db.query(User).filter_by(username=username).first()

            if not user:
                p_hash = hash_password(user_data["password"])
                user = User(
                    username=username,
                    email=user_data["email"],
                    password_hash=p_hash,
                    is_active=True
                )
                db.add(user)
                db.flush()
                print(f"[+] Created user: {username} ({user_data['email']})")
            else:
                user.is_active = True
                user.email = user_data["email"]

            # Assign roles
            target_role_objs = [existing_roles[r_name] for r_name in user_data["roles"] if r_name in existing_roles]
            user.roles = target_role_objs
            db.flush()

        db.commit()
        print("\n=== Demo Accounts Seeded Successfully ===")
        print("Accounts Summary:")
        for u in DEMO_USERS:
            print(f"  - Username: {u['username']:14s} | Password: {u['password']:14s} | Roles: {', '.join(u['roles'])}")
            
    finally:
        db.close()


if __name__ == "__main__":
    seed()

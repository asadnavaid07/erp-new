"""
Seed script to create and update demo accounts for ARG Procurement RBAC:
1. employee / Employee@1234 (Employee / Requestor: Tariq Khan)
2. dept_head / DeptHead@1234 (Department Head: Muhammad Usman)
3. hr_officer / HROfficer@1234 (HR Officer: People & Staff Operations)
4. admin_officer / Admin@123456 (System Admin: Syed Ali Shah)
5. procurement / Procure@1234 (Procurement Officer: Bilal Ahmed)
6. cfo / CFO@12345678 (Chief Financial Officer: Farhan Zaidi)
7. ceo / CEO@12345678 (Group CEO: Mian Muhammad)
8. stock_keeper / Stock@1234567 (Store In-Charge: Hamid Raza)
9. khizra / Khizra@123456 (Superadmin / Full System Access)
"""
import sys
import os

backend_dir = r"C:\Users\Administrator\Desktop\ERP_Contribution\erp-frontend\erp-backend"
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.database import SessionLocal
from app.models.security import User, Role
from app.security import hash_password
from sqlalchemy import text


DEMO_USERS = [
    {
        "username": "khizra",
        "email": "khizra@erp.com",
        "password": "Khizra@123456",
        "roles": ["CEO", "CFO", "ADMIN", "HR_OFFICER", "EMPLOYEE", "BUYING_HEAD", "MANUFACTURING_HEAD"]
    },
    {
        "username": "employee",
        "email": "employee@arg.com",
        "password": "Employee@1234",
        "roles": ["EMPLOYEE"]
    },
    {
        "username": "dept_head",
        "email": "dept.head@arg.com",
        "password": "DeptHead@1234",
        "roles": ["MANUFACTURING_HEAD", "EMPLOYEE"]
    },
    {
        "username": "hr_officer",
        "email": "hr.officer@arg.com",
        "password": "HROfficer@1234",
        "roles": ["HR_OFFICER", "EMPLOYEE"]
    },
    {
        "username": "admin_officer",
        "email": "admin.officer@arg.com",
        "password": "Admin@123456",
        "roles": ["ADMIN", "EMPLOYEE"]
    },
    {
        "username": "procurement",
        "email": "procurement@arg.com",
        "password": "Procure@1234",
        "roles": ["BUYING_HEAD", "BUYING_EMPLOYEE", "EMPLOYEE"]
    },
    {
        "username": "cfo",
        "email": "cfo@arg.com",
        "password": "CFO@12345678",
        "roles": ["CFO", "FINANCE_HEAD", "EMPLOYEE"]
    },
    {
        "username": "ceo",
        "email": "ceo@arg.com",
        "password": "CEO@12345678",
        "roles": ["CEO", "ADMIN"]
    },
    {
        "username": "stock_keeper",
        "email": "stock.keeper@arg.com",
        "password": "Stock@1234567",
        "roles": ["STOCK_HEAD", "STOCK_EMPLOYEE", "EMPLOYEE"]
    }
]


def seed():
    print("=== Seeding / Updating Demo Accounts for ARG Procurement RBAC ===")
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

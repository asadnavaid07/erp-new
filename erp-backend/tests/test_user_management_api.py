import secrets
import unittest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.models.security import Role, User
from app.security import hash_password


class EmployeeAccountApiTests(unittest.TestCase):
    def setUp(self):
        self.engine=create_engine("sqlite:///:memory:",connect_args={"check_same_thread":False},poolclass=StaticPool)
        @event.listens_for(self.engine,"connect")
        def fk(connection,_record): connection.execute("PRAGMA foreign_keys=ON")
        Base.metadata.create_all(self.engine)
        self.db=Session(self.engine,expire_on_commit=False)
        ceo_role=Role(name="CEO",description="CEO")
        self.head_role=Role(name="MANUFACTURING_HEAD",description="Manufacturing head")
        employee_role=Role(name="MANUFACTURING_EMPLOYEE",description="Manufacturing employee")
        admin=User(username="ceo-test",email="ceo@test.local",password_hash=hash_password(secrets.token_urlsafe(20)),roles=[ceo_role],is_active=True)
        head=User(username="mfg-head",email="head@test.local",password_hash=hash_password(secrets.token_urlsafe(20)),roles=[self.head_role],is_active=True)
        self.admin_password=secrets.token_urlsafe(20);admin.password_hash=hash_password(self.admin_password)
        self.head_password=secrets.token_urlsafe(20);head.password_hash=hash_password(self.head_password)
        self.db.add_all([admin,head,employee_role]);self.db.commit()
        self.admin_id=admin.id
        def override_db():
            session=Session(self.engine,expire_on_commit=False)
            try: yield session
            finally: session.close()
        app.dependency_overrides[get_db]=override_db
        self.client=TestClient(app)
        self.admin_token=self.login("ceo-test",self.admin_password)
        self.head_token=self.login("mfg-head",self.head_password)

    def tearDown(self):
        app.dependency_overrides.pop(get_db,None);self.client.close();self.db.close();self.engine.dispose()

    def login(self,username,password):
        response=self.client.post("/api/auth/login",json={"username_or_email":username,"password":password})
        self.assertEqual(response.status_code,200,response.text)
        return response.json()["access_token"]

    @staticmethod
    def auth(token): return {"Authorization":f"Bearer {token}"}

    def test_ceo_creates_employee_that_can_login_with_role(self):
        response=self.client.post("/api/admin/users",headers=self.auth(self.admin_token),json={
            "username":"new.operator","email":"operator@example.test","password":"A-long-demo-password-123","role":"MANUFACTURING_EMPLOYEE"})
        self.assertEqual(response.status_code,201,response.text)
        self.assertEqual(response.json()["role"],"MANUFACTURING_EMPLOYEE")
        self.assertNotIn("password",response.json());self.assertNotIn("password_hash",response.json())
        stored=self.db.query(User).filter_by(username="new.operator").one()
        self.assertNotEqual(stored.password_hash,"A-long-demo-password-123")
        employee_token=self.login("new.operator","A-long-demo-password-123")
        me=self.client.get("/api/auth/me",headers=self.auth(employee_token))
        self.assertEqual(me.status_code,200)
        self.assertEqual(me.json()["roles"],["MANUFACTURING_EMPLOYEE"])
        self.assertEqual(self.client.get("/api/cash/employee/dashboard",headers=self.auth(employee_token)).status_code,200)
        self.assertEqual(self.client.get("/api/admin/users",headers=self.auth(self.admin_token)).status_code,200)

    def test_employee_cannot_create_users_and_admin_role_cannot_be_assigned(self):
        body={"username":"blocked.user","email":"blocked@example.test","password":"A-long-demo-password-123","role":"EMPLOYEE"}
        response=self.client.post("/api/admin/users",headers=self.auth(self.head_token),json=body)
        self.assertEqual(response.status_code,403)
        body.update(username="bad.admin",email="bad-admin@example.test",role="ADMIN")
        response=self.client.post("/api/admin/users",headers=self.auth(self.admin_token),json=body)
        self.assertEqual(response.status_code,422)

    def test_any_signed_in_user_can_change_own_password(self):
        other_session=self.login("ceo-test",self.admin_password)
        response=self.client.post("/api/auth/change-password",headers=self.auth(self.admin_token),json={
            "current_password":self.admin_password,"new_password":"A-new-password-for-this-user-987"})
        self.assertEqual(response.status_code,204,response.text)
        self.assertEqual(self.client.get("/api/auth/me",headers=self.auth(self.admin_token)).status_code,200)
        self.assertEqual(self.client.get("/api/auth/me",headers=self.auth(other_session)).status_code,401)
        self.assertEqual(self.client.post("/api/auth/login",json={"username_or_email":"ceo-test","password":self.admin_password}).status_code,401)
        self.assertEqual(self.client.post("/api/auth/login",json={"username_or_email":"ceo-test","password":"A-new-password-for-this-user-987"}).status_code,200)


if __name__=="__main__": unittest.main()

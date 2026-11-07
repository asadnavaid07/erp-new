from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.security import Role, User
from app.schemas.security import EmployeeAccountResponse, EmployeeCreate
from app.security import hash_password, require_roles

router = APIRouter(prefix="/api/admin/users", tags=["User Management"])
require_admin = require_roles("CEO", "ADMIN")
EMPLOYEE_ROLES = {
    "EMPLOYEE", "FINANCE_EMPLOYEE", "SALES_EMPLOYEE", "BUYING_EMPLOYEE",
    "STOCK_EMPLOYEE", "MANUFACTURING_EMPLOYEE", "SUPPORT_EMPLOYEE",
}


def _account(user: User) -> EmployeeAccountResponse:
    role_names = sorted(role.name for role in user.roles if role.name in EMPLOYEE_ROLES)
    return EmployeeAccountResponse(id=user.id, username=user.username, email=user.email,
        role=role_names[0] if role_names else "EMPLOYEE", is_active=user.is_active, created_at=user.created_at)


@router.get("", response_model=list[EmployeeAccountResponse])
def list_employee_accounts(db: Session = Depends(get_db), _actor: User = Depends(require_admin)):
    users = db.query(User).join(User.roles).filter(Role.name.in_(EMPLOYEE_ROLES)).distinct().order_by(User.username).all()
    return [_account(user) for user in users]


@router.post("", response_model=EmployeeAccountResponse, status_code=status.HTTP_201_CREATED)
def create_employee_account(payload: EmployeeCreate, db: Session = Depends(get_db), actor: User = Depends(require_admin)):
    username, email = payload.username.strip().casefold(), payload.email.strip().casefold()
    if db.query(User).filter((func.lower(User.username) == username) | (func.lower(User.email) == email)).first():
        raise HTTPException(status_code=409, detail="That username or email is already assigned to an account")
    role = db.query(Role).filter_by(name=payload.role).one_or_none()
    if role is None:
        raise HTTPException(status_code=409, detail="The selected role is not configured; apply database migrations first")
    try:
        user = User(username=username, email=email, password_hash=hash_password(payload.password),
            is_active=True, roles=[role])
        db.add(user)
        db.flush()
        db.commit()
        db.refresh(user)
        return _account(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="That username or email is already assigned to an account") from exc
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=422, detail=str(exc)) from exc

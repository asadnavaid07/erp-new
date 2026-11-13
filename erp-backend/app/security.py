"""Password hashing and revocable opaque bearer sessions (no signing secret required)."""

import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.security import AuthSession, Role, User


TOKEN_TTL_MINUTES = int(os.getenv("AUTH_TOKEN_TTL_MINUTES", "30"))
if not 1 <= TOKEN_TTL_MINUTES <= 1440:
    raise RuntimeError("AUTH_TOKEN_TTL_MINUTES must be between 1 and 1440")

SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_KEY_LENGTH = 64
DUMMY_SALT = bytes.fromhex("1f" * 16)
bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    if not 12 <= len(password) <= 1024:
        raise ValueError("Password must be between 12 and 1024 characters")
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=SCRYPT_N, r=SCRYPT_R,
                            p=SCRYPT_P, dklen=SCRYPT_KEY_LENGTH)
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded: str | None) -> bool:
    if not encoded:
        hashlib.scrypt(password.encode("utf-8"), salt=DUMMY_SALT, n=SCRYPT_N, r=SCRYPT_R,
                       p=SCRYPT_P, dklen=SCRYPT_KEY_LENGTH)
        return False
    try:
        algorithm, n, r, p, salt_hex, expected_hex = encoded.split("$", 5)
        if algorithm != "scrypt":
            return False
        actual = hashlib.scrypt(password.encode("utf-8"), salt=bytes.fromhex(salt_hex), n=int(n),
                                r=int(r), p=int(p), dklen=len(bytes.fromhex(expected_hex)))
        return hmac.compare_digest(actual, bytes.fromhex(expected_hex))
    except (ValueError, TypeError, MemoryError):
        return False


def issue_session(db: Session, user: User) -> tuple[str, AuthSession]:
    token = secrets.token_urlsafe(48)
    now = datetime.utcnow()
    session = AuthSession(
        user_id=user.id,
        token_hash=hashlib.sha256(token.encode("ascii")).hexdigest(),
        expires_at=now + timedelta(minutes=TOKEN_TTL_MINUTES),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return token, session


def revoke_session(db: Session, session: AuthSession) -> None:
    session.revoked_at = datetime.utcnow()
    db.commit()


def get_current_session(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> tuple[User, AuthSession]:
    unauthorized = HTTPException(
        status_code=401,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    token_hash = hashlib.sha256(credentials.credentials.encode("utf-8")).hexdigest()
    session = db.query(AuthSession).filter(AuthSession.token_hash == token_hash).first()
    now = datetime.utcnow()
    if session is None or session.revoked_at is not None or session.expires_at <= now:
        raise unauthorized
    if not session.user.is_active:
        raise HTTPException(status_code=401, detail="User account is inactive", headers={"WWW-Authenticate": "Bearer"})
    return session.user, session


def require_roles(*role_names: str):
    def dependency(current=Depends(get_current_session), db: Session = Depends(get_db)) -> User:
        user, _session = current
        names = {role.name for role in db.query(Role).join(Role.users).filter(User.id == user.id).all()}
        if not names.intersection(role_names):
            raise HTTPException(status_code=403, detail="Insufficient role for this operation")
        return user
    return dependency


EMPLOYEE_ROLE_NAMES = (
    "EMPLOYEE", "FINANCE_EMPLOYEE", "SALES_EMPLOYEE", "BUYING_EMPLOYEE",
    "STOCK_EMPLOYEE", "MANUFACTURING_EMPLOYEE", "SUPPORT_EMPLOYEE",
)
require_cfo = require_roles("CFO", "ADMIN", "CEO", "FINANCE_HEAD")
require_employee = require_roles(*EMPLOYEE_ROLE_NAMES, "ADMIN", "CEO")
require_cash_user = require_roles(*EMPLOYEE_ROLE_NAMES, "CFO", "ADMIN", "CEO", "FINANCE_HEAD")

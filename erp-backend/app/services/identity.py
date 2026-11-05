import re
from datetime import datetime

from sqlalchemy.orm import Session

from app.models.security import AuthSession, Role, User
from app.security import hash_password


def provision_first_cfo(db: Session, *, username: str, email: str, password: str) -> User:
    username = username.strip().casefold()
    email = email.strip().casefold()
    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,80}", username):
        raise ValueError("Username must be 3-80 characters using letters, numbers, dot, underscore, or dash")
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise ValueError("Enter a valid email address")
    role = db.query(Role).filter(Role.name == "CFO").one_or_none()
    if role is None:
        raise ValueError("CFO role is missing; apply migrations first")
    if db.query(User).join(User.roles).filter(Role.name == "CFO").first():
        raise ValueError("A CFO account already exists")
    if db.query(User).filter((User.username == username) | (User.email == email)).first():
        raise ValueError("That username or email is already assigned to a user")
    user = User(username=username, email=email, password_hash=hash_password(password),
                is_active=True, roles=[role])
    db.add(user)
    db.flush()
    return user


def reset_cfo_password(db: Session, *, username: str, password: str) -> User:
    user = db.query(User).join(User.roles).filter(
        User.username == username, Role.name == "CFO"
    ).with_for_update().one_or_none()
    if user is None:
        raise ValueError("CFO account not found")
    user.password_hash = hash_password(password)
    now = datetime.utcnow()
    for session in db.query(AuthSession).filter(
        AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)
    ).all():
        session.revoked_at = now
    db.flush()
    return user

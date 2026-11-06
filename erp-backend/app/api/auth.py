from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.security import AuthSession, User
from app.schemas.security import LoginRequest, PasswordChange, TokenResponse, UserResponse, user_response
from app.security import (
    TOKEN_TTL_MINUTES,
    get_current_session,
    issue_session,
    revoke_session,
    hash_password,
    verify_password,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    identifier = payload.username_or_email.strip().casefold()
    user = db.query(User).filter(
        or_(func.lower(User.username) == identifier, func.lower(User.email) == identifier)
    ).first()
    valid = verify_password(payload.password, user.password_hash if user else None)
    if user is None or not user.is_active or not valid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="Invalid username/email or password",
                            headers={"WWW-Authenticate": "Bearer"})
    token, _session = issue_session(db, user)
    return TokenResponse(access_token=token, expires_in=TOKEN_TTL_MINUTES * 60)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(current=Depends(get_current_session), db: Session = Depends(get_db)):
    _user, session = current
    revoke_session(db, session)


@router.get("/me", response_model=UserResponse)
def current_user(current=Depends(get_current_session)):
    user, _session = current
    return user_response(user)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(payload: PasswordChange, current=Depends(get_current_session), db: Session = Depends(get_db)):
    user, active_session = current
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    if verify_password(payload.new_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Choose a different password")
    user.password_hash = hash_password(payload.new_password)
    now = datetime.utcnow()
    db.query(AuthSession).filter(AuthSession.user_id == user.id,
        AuthSession.id != active_session.id, AuthSession.revoked_at.is_(None)).update(
            {AuthSession.revoked_at: now}, synchronize_session=False)
    db.commit()

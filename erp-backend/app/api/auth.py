from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.security import User
from app.schemas.security import LoginRequest, TokenResponse, UserResponse, user_response
from app.security import (
    TOKEN_TTL_MINUTES,
    get_current_session,
    issue_session,
    revoke_session,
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

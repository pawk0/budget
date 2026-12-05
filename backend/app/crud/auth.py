from datetime import timedelta

from fastapi import HTTPException, status
from sqlmodel import Session

from ..config import ACCESS_TOKEN_EXPIRE_MINUTES
from ..security import create_access_token, verify_password
from . import users as user_crud


def authenticate_user(session: Session, username: str, password: str) -> dict:
    """Authenticate user and return access token."""
    user = user_crud.get_user_by_login(session, username)

    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.login}, expires_delta=access_token_expires
    )

    return {"access_token": access_token, "token_type": "bearer"}

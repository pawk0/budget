from typing import Optional
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import User
from ..schemas.schemas import UserCreate
from ..security import get_password_hash

def get_user_by_login(session: Session, login: str) -> Optional[User]:
    """Get user by login."""
    return session.exec(select(User).where(User.login == login)).first()

def get_user_by_id(session: Session, user_id: int) -> Optional[User]:
    """Get user by ID."""
    return session.exec(select(User).where(User.id == user_id)).first()

def create_user(session: Session, user: UserCreate) -> User:
    """Create new user."""
    # Check if user exists
    if get_user_by_login(session, user.login):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )
    
    # Create user
    db_user = User(
        login=user.login,
        password_hash=get_password_hash(user.password),
        base_currency_id=user.base_currency_id
    )
    session.add(db_user)
    session.commit()
    session.refresh(db_user)
    return db_user 
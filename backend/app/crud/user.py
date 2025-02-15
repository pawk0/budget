from typing import Optional
from sqlmodel import Session, select
from fastapi import HTTPException, status
from decimal import Decimal
from ..models.models import User, Currency
from ..schemas.schemas import UserCreate
from ..security import get_password_hash

def get_user_by_login(session: Session, login: str) -> Optional[User]:
    """Get user by login."""
    return session.exec(select(User).where(User.login == login)).first()

def get_user_by_id(session: Session, user_id: int) -> Optional[User]:
    """Get user by ID."""
    return session.exec(select(User).where(User.id == user_id)).first()

def create_default_currency(session: Session, user_id: int) -> Currency:
    """Create default PLN currency for a user."""
    currency = Currency(
        user_id=user_id,
        name="Polski Złoty",
        iso_code="PLN",
        exchange_rate=Decimal("1.0")
    )
    session.add(currency)
    session.flush()
    return currency

def create_user(session: Session, user: UserCreate) -> User:
    """Create new user with default currency in a transaction."""
    # Check if user exists
    if get_user_by_login(session, user.login):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )
    
    try:
        # Create user without base currency
        db_user = User(
            login=user.login,
            password_hash=get_password_hash(user.password)
        )
        session.add(db_user)
        session.flush()  # Flush to get user.id
        
        # Create default currency
        default_currency = create_default_currency(session, db_user.id)
        
        # Update user with base currency
        db_user.base_currency_id = default_currency.id
        session.add(db_user)
        
        # Commit the transaction
        session.commit()
        session.refresh(db_user)
        return db_user
        
    except Exception as e:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error creating user: {str(e)}"
        ) 
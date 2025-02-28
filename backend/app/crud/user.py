from typing import Optional
from sqlmodel import Session, select
from fastapi import HTTPException, status
from decimal import Decimal
from ..models import User, Currency
from ..schemas import UserCreate, UserUpdate
from ..security import get_password_hash


def get_user_by_login(session: Session, login: str) -> Optional[User]:
    """Get user by login."""
    statement = select(User).where(User.login == login)
    return session.exec(statement).first()


def get_user_by_id(session: Session, user_id: int) -> Optional[User]:
    """Get user by ID."""
    statement = select(User).where(User.id == user_id)
    return session.exec(statement).first()


def create_user(session: Session, user: UserCreate) -> User:
    """Create new user with default currency in a transaction."""
    # Check if user exists
    if get_user_by_login(session, user.login):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )

    # Create user without base currency
    db_user = User(
        login=user.login,
        password_hash=get_password_hash(user.password),
    )
    session.add(db_user)
    session.flush()
    # Create default currency
    default_currency = Currency(
        name="Polski Złoty",
        iso_code="PLN",
        exchange_rate=Decimal("1.0"),
        user_id=db_user.id,
        is_custom=False,
    )
    session.add(default_currency)

    # Update user with base currency
    db_user.base_currency = default_currency

    return db_user


# TODO: Prevent setting User's base currency as custom.
# TODO: Prevent setting custom currency as User's base
def update_user(session: Session, user: UserUpdate) -> User:
    pass

from typing import Optional
from sqlmodel import Session, select
from fastapi import HTTPException, status
from decimal import Decimal, ROUND_HALF_UP

from ..models import User, Currency
from ..schemas import UserCreate, UserUpdate
from ..security import get_password_hash


# TODO: lowercase login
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


def update_user(session: Session, user_update: UserUpdate, db_user: User) -> User:
    update_data: dict = user_update.model_dump(exclude_unset=True)

    # Check if user with updated login exists
    if ("login" in update_data and update_data["login"] != db_user.login and
            get_user_by_login(session, update_data["login"])):

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )

    if "base_currency_id" in update_data and update_data["base_currency_id"] != db_user.base_currency_id:
        # Check if currency exists
        statement = select(Currency).where(
            Currency.user_id == db_user.id,
            Currency.id == update_data["base_currency_id"]
        )
        new_base_currency = session.exec(statement).first()

        if not new_base_currency:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Currency not found"
            )

        # Prevent setting custom currency as User's base
        if new_base_currency.is_custom:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Custom currency cannot be a Base Currency"
            )

        # Recalculate exchange rates of all user currencies
        new_base_currency_rate_to_old = new_base_currency.exchange_rate
        for currency in db_user.currencies:
            if currency.id == new_base_currency.id:
                currency.exchange_rate = Decimal("1.0")
            else:
                value = currency.exchange_rate / new_base_currency_rate_to_old
                currency.exchange_rate = value.quantize(
                    Decimal("0.00000000"),
                    rounding=ROUND_HALF_UP
                )
            session.add(currency)

    for key, value in update_data.items():
        if key == "password":
            setattr(db_user, "password_hash", get_password_hash(value))
        else:
            setattr(db_user, key, value)

    session.add(db_user)
    return db_user

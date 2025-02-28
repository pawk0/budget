from typing import Sequence, Optional

from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models import Currency, User
from ..schemas import CurrencyCreate, CurrencyUpdate


def validate_currency_data(
        session: Session,
        user_id: int,
        currency_data: CurrencyCreate | CurrencyUpdate,
        currency_id: Optional[int] = None
) -> None:
    """
    Validate currency data to ensure no duplication of name or ISO code.
    If currency_id is provided, exclude that currency from the check (useful for updates).
    """
    name = getattr(currency_data, 'name', None)
    iso_code = getattr(currency_data, 'iso_code', None)

    # Check for duplicate name
    if name:
        statement = select(Currency).where(
            Currency.user_id == user_id,
            Currency.name == name
        )
        if currency_id is not None:
            statement = statement.where(Currency.id != currency_id)
        existing_currency = session.exec(statement).first()
        if existing_currency:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A currency with this name already exists."
            )

    # Check for duplicate ISO code
    if iso_code:
        statement = select(Currency).where(
            Currency.user_id == user_id,
            Currency.iso_code == iso_code
        )
        if currency_id is not None:
            statement = statement.where(Currency.id != currency_id)
        existing_currency = session.exec(statement).first()
        if existing_currency:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A currency with this ISO code already exists."
            )


def get_currency(session: Session, user_id: int, currency_id: int) -> Currency:
    """Get a specific currency by ID for a user."""
    statement = select(Currency).where(
        Currency.user_id == user_id,
        Currency.id == currency_id
    )
    currency = session.exec(statement).first()

    if not currency:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Currency not found"
        )
    return currency


def get_currencies(session: Session, user_id: int) -> Sequence[Currency]:
    """Get all currencies for a user."""
    statement = select(Currency).where(
        Currency.user_id == user_id
    )
    groups = session.exec(statement).all()
    return groups


def create_currency(
        session: Session,
        user_id: int,
        currency: CurrencyCreate
) -> Currency:
    """Create a new currency for a user."""
    validate_currency_data(session, user_id, currency)

    db_currency = Currency(
        user_id=user_id,
        name=currency.name,
        iso_code=currency.iso_code,
        exchange_rate=currency.exchange_rate,
        is_custom=currency.is_custom,
    )
    session.add(db_currency)
    return db_currency

# TODO: Ensure the user's base currency cannot have its exchange_rate changed from 1.0.
# TODO: Prevent setting User's base currency as custom.
# TODO: Prevent updating the ISO code of the user's base currency if the user has other currencies (to avoid breaking exchange rate relationships).
# TODO: Prevent ISO code updates for non-custom currencies (is_custom=False) if they are linked to transactions (incomes, expenses, transfers, Accounts etc.).
def update_currency(
        session: Session,
        user_id: int,
        currency_id: int,
        currency_update: CurrencyUpdate
) -> Currency:
    """Update a currency."""
    db_currency = get_currency(session, user_id, currency_id)
    validate_currency_data(session, user_id, currency_update, currency_id)

    # Update fields
    update_data = currency_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_currency, key, value)

    session.add(db_currency)
    return db_currency


def delete_currency(session: Session, user_id: int, currency_id: int) -> None:
    """Delete a currency."""
    currency = get_currency(session, user_id, currency_id)

    # Check if this is user's base currency
    statement = select(User).where(User.base_currency_id == currency_id)
    user = session.exec(statement).first()

    if user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete base currency"
        )

    # Check for associated bank accounts
    if currency.bank_accounts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete currency that has associated bank accounts"
        )

    # Check for associated incomes
    if currency.incomes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete currency that has associated income transactions"
        )

    # Check for associated expenses
    if currency.expenses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete currency that has associated expense transactions"
        )

    session.delete(currency)

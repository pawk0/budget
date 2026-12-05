from collections.abc import Sequence
from decimal import Decimal

from fastapi import HTTPException, status
from sqlmodel import Session, select

from ..models import Currency, User
from ..schemas import CurrencyBulkRateUpdate, CurrencyCreate, CurrencyUpdate
from ..utils import utcnow


def validate_currency_data_duplicates(
        session: Session,
        user_id: int,
        currency_data: CurrencyCreate | CurrencyUpdate,
        currency_id: int | None = None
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
    currencies = session.exec(statement).all()
    return currencies


def create_currency(
        session: Session,
        user_id: int,
        currency: CurrencyCreate
) -> Currency:
    """Create a new currency for a user."""
    validate_currency_data_duplicates(session, user_id, currency)

    db_currency = Currency(
        user_id=user_id,
        name=currency.name,
        iso_code=currency.iso_code,
        exchange_rate=currency.exchange_rate,
        is_custom=currency.is_custom,
    )
    session.add(db_currency)
    return db_currency


def update_currency(
        session: Session,
        user_id: int,
        currency_id: int,
        currency_update: CurrencyUpdate
) -> Currency:
    """Update a currency."""
    db_currency: Currency = get_currency(session, user_id, currency_id)
    validate_currency_data_duplicates(session, user_id, currency_update, currency_id)
    update_data: dict = currency_update.model_dump(exclude_unset=True)

    statement = select(User).where(
        User.id == user_id,
    )
    user: User = session.exec(statement).first()
    is_base: bool = user.base_currency_id == currency_id

    if is_base:
        # Prevent updating exchange rate of User's base currency
        if "exchange_rate" in update_data and update_data["exchange_rate"] != Decimal("1.0"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Base currency exchange rate must remain 1.0"
            )

        # Prevent changing user's base currency to custom currency
        if "is_custom" in update_data and update_data["is_custom"] is True:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Base currency cannot be changed to custom currency"
            )

    # Prevent ISO code updates for non-custom currencies (is_custom=False) if they are linked to transactions.
    if not db_currency.is_custom and (db_currency.incomes or db_currency.expenses or db_currency.bank_accounts):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Currency cannot be modified as it has linked transactions, accounts, or expenses."
        )

    # Update fields
    for key, value in update_data.items():
        setattr(db_currency, key, value)

    db_currency.updated_at = utcnow()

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


def update_currency_rates(
        session: Session,
        user_id: int,
        bulk_update: CurrencyBulkRateUpdate
) -> list[Currency]:
    """
    Update exchange rates for multiple currencies.
    Excludes base and custom currencies.
    """
    # Get user to find base currency
    statement = select(User).where(User.id == user_id)
    user = session.exec(statement).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    base_currency_id = user.base_currency_id

    # Get all non-custom, non-base currencies for the user
    statement = select(Currency).where(
        Currency.user_id == user_id,
        Currency.is_custom == False,  # noqa: E712 (SQL expression)
        Currency.id != base_currency_id
    )
    eligible_currencies = session.exec(statement).all()
    eligible_map = {c.iso_code: c for c in eligible_currencies}

    updated_currencies = []
    now = utcnow()

    for update in bulk_update.updates:
        if update.iso_code in eligible_map:
            db_currency = eligible_map[update.iso_code]
            db_currency.exchange_rate = update.exchange_rate
            db_currency.updated_at = now
            session.add(db_currency)
            updated_currencies.append(db_currency)

    return updated_currencies

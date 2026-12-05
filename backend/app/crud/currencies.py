from collections.abc import Sequence
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError, NotFoundError
from ..models import Currency, User
from ..schemas import CurrencyBulkRateUpdate, CurrencyCreate, CurrencyUpdate
from ..utils import utcnow
from .common import apply_update, ensure_unique, get_owned, has_related


def validate_currency_data_duplicates(
    session: Session, user_id: int, currency_data: CurrencyCreate | CurrencyUpdate, currency_id: int | None = None
) -> None:
    """
    Validate currency data to ensure no duplication of name or ISO code.
    If currency_id is provided, exclude that currency from the check (useful for updates).
    """
    if currency_data.name:
        ensure_unique(
            session,
            Currency,
            user_id,
            "A currency with this name already exists.",
            exclude_id=currency_id,
            name=currency_data.name,
        )
    if currency_data.iso_code:
        ensure_unique(
            session,
            Currency,
            user_id,
            "A currency with this ISO code already exists.",
            exclude_id=currency_id,
            iso_code=currency_data.iso_code,
        )


def get_currency(session: Session, user_id: int, currency_id: int) -> Currency:
    """Get a specific currency by ID for a user."""
    return get_owned(session, Currency, user_id, currency_id, "Currency not found")


def get_currencies(session: Session, user_id: int) -> Sequence[Currency]:
    """Get all currencies for a user."""
    statement = select(Currency).where(Currency.user_id == user_id)
    return session.scalars(statement).all()


def create_currency(session: Session, user_id: int, currency: CurrencyCreate) -> Currency:
    """Create a new currency for a user."""
    validate_currency_data_duplicates(session, user_id, currency)

    db_currency = Currency(user_id=user_id, **currency.model_dump())
    session.add(db_currency)
    return db_currency


def update_currency(session: Session, user_id: int, currency_id: int, currency_update: CurrencyUpdate) -> Currency:
    """Update a currency."""
    db_currency: Currency = get_currency(session, user_id, currency_id)
    validate_currency_data_duplicates(session, user_id, currency_update, currency_id)
    update_data: dict = currency_update.model_dump(exclude_unset=True)

    statement = select(User).where(
        User.id == user_id,
    )
    user: User = session.scalars(statement).first()
    is_base: bool = user.base_currency_id == currency_id

    if is_base:
        # Prevent updating exchange rate of User's base currency
        if "exchange_rate" in update_data and update_data["exchange_rate"] != Decimal("1.0"):
            raise InvalidInputError("Base currency exchange rate must remain 1.0")

        # Prevent changing user's base currency to custom currency
        if "is_custom" in update_data and update_data["is_custom"] is True:
            raise InvalidInputError("Base currency cannot be changed to custom currency")

    # Prevent ISO code updates for non-custom currencies (is_custom=False) if they are linked to transactions.
    if not db_currency.is_custom and (
        has_related(session, Currency.incomes, db_currency.id)
        or has_related(session, Currency.expenses, db_currency.id)
        or has_related(session, Currency.bank_accounts, db_currency.id)
    ):
        raise InvalidInputError("Currency cannot be modified as it has linked transactions, accounts, or expenses.")

    apply_update(db_currency, update_data)
    db_currency.updated_at = utcnow()
    return db_currency


def delete_currency(session: Session, user_id: int, currency_id: int) -> None:
    """Delete a currency."""
    currency = get_currency(session, user_id, currency_id)

    # Check if this is user's base currency
    statement = select(User).where(User.base_currency_id == currency_id)
    user = session.scalars(statement).first()

    if user:
        raise InvalidInputError("Cannot delete base currency")

    # Check for associated bank accounts
    if has_related(session, Currency.bank_accounts, currency.id):
        raise InvalidInputError("Cannot delete currency that has associated bank accounts")

    # Check for associated incomes
    if has_related(session, Currency.incomes, currency.id):
        raise InvalidInputError("Cannot delete currency that has associated income transactions")

    # Check for associated expenses
    if has_related(session, Currency.expenses, currency.id):
        raise InvalidInputError("Cannot delete currency that has associated expense transactions")

    session.delete(currency)


def update_currency_rates(session: Session, user_id: int, bulk_update: CurrencyBulkRateUpdate) -> list[Currency]:
    """
    Update exchange rates for multiple currencies.
    Excludes base and custom currencies.
    """
    # Get user to find base currency
    statement = select(User).where(User.id == user_id)
    user = session.scalars(statement).first()
    if not user:
        raise NotFoundError("User not found")
    base_currency_id = user.base_currency_id

    # Get all non-custom, non-base currencies for the user
    statement = select(Currency).where(
        Currency.user_id == user_id,
        Currency.is_custom == False,  # noqa: E712 (SQL expression)
        Currency.id != base_currency_id,
    )
    eligible_currencies = session.scalars(statement).all()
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

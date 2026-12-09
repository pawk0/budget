from bisect import bisect_right
from collections import defaultdict
from collections.abc import Sequence
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError, NotFoundError
from ..models import Currency, ExchangeRate, RateSource, User
from ..models.exchange_rate import BUDGET_RATE_SOURCES
from ..schemas import CurrencyBulkRateUpdate, CurrencyCreate, CurrencyUpdate
from ..utils import utcnow
from .common import apply_update, ensure_unique, get_owned, has_related


def _base_currency_id(session: Session, user_id: int) -> int | None:
    user = session.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return user.base_currency_id


def record_rate(
    session: Session,
    currency: Currency,
    quote_currency_id: int,
    rate: Decimal,
    rate_date: date,
    source: RateSource = RateSource.MANUAL,
) -> None:
    """Store `currency`'s rate in the quote currency from `rate_date` on, replacing one from the same day and source.

    `Currency.exchange_rate` holds the latest rate: it is updated unless a later-dated rate exists.
    """
    if rate_date > utcnow().date():
        raise InvalidInputError("Exchange rate date cannot be in the future")
    if currency.id is None:
        session.flush()  # A new currency needs its id

    pair = (
        ExchangeRate.currency_id == currency.id,
        ExchangeRate.quote_currency_id == quote_currency_id,
    )
    latest_date = session.scalar(select(func.max(ExchangeRate.rate_date)).where(*pair))
    existing = session.scalars(
        select(ExchangeRate).where(*pair, ExchangeRate.rate_date == rate_date, ExchangeRate.source == source)
    ).first()
    if existing is None:
        session.add(
            ExchangeRate(
                user_id=currency.user_id,
                currency_id=currency.id,
                quote_currency_id=quote_currency_id,
                rate_date=rate_date,
                rate=rate,
                source=source,
            )
        )
    else:
        existing.rate = rate

    if latest_date is None or rate_date >= latest_date:
        currency.exchange_rate = rate
        currency.updated_at = utcnow()


def _rate_as_of(series: list[tuple[date, Decimal]], day: date) -> Decimal:
    """The rate in effect on `day` in a date-sorted series: the latest on or before it, else the first."""
    index = bisect_right(series, day, key=lambda entry: entry[0])
    return series[max(index - 1, 0)][1]


def derive_rates_for_new_base(session: Session, user_id: int, old_base: Currency, new_base: Currency) -> None:
    """Add every currency's rate history in `new_base`, computed from the history in `old_base`.

    Run before the base currency changes. Rates are added, never rewritten: the history in `old_base` stays, and a
    day that already has a rate in `new_base` (e.g. from an earlier switch) keeps it.
    """
    rows = session.scalars(
        select(ExchangeRate)
        .where(
            ExchangeRate.user_id == user_id,
            ExchangeRate.quote_currency_id == old_base.id,
            ExchangeRate.source.in_(BUDGET_RATE_SOURCES),
        )
        .order_by(ExchangeRate.rate_date, ExchangeRate.id)
    ).all()
    by_currency: dict[int, dict[date, Decimal]] = defaultdict(dict)
    for row in rows:
        by_currency[row.currency_id][row.rate_date] = row.rate  # The latest written rate of a day wins
    series = {currency_id: sorted(rates.items()) for currency_id, rates in by_currency.items()}

    # How much of the old base one unit of the new base was worth, day by day.
    new_base_series = series.pop(new_base.id, None)
    if new_base_series is None:
        raise ValueError(f"No exchange rate history for {new_base.iso_code} in {old_base.iso_code}")
    new_base_days = [day for day, _ in new_base_series]
    # The old base is worth exactly 1 of itself on every day.
    series[old_base.id] = [(new_base_days[0], Decimal(1))]

    existing = {
        (currency_id, day)
        for currency_id, day in session.execute(
            select(ExchangeRate.currency_id, ExchangeRate.rate_date).where(
                ExchangeRate.user_id == user_id, ExchangeRate.quote_currency_id == new_base.id
            )
        )
    }
    for currency_id, currency_series in series.items():
        first_day = currency_series[0][0]
        # A change in either rate changes the rate between them.
        days = sorted({day for day, _ in currency_series} | {day for day in new_base_days if day >= first_day})
        for day in days:
            if (currency_id, day) in existing:
                continue
            rate = _rate_as_of(currency_series, day) / _rate_as_of(new_base_series, day)
            session.add(
                ExchangeRate(
                    user_id=user_id,
                    currency_id=currency_id,
                    quote_currency_id=new_base.id,
                    rate_date=day,
                    rate=rate.quantize(Decimal("0.00000001"), rounding=ROUND_HALF_UP),
                    source=RateSource.DERIVED,
                )
            )
    session.flush()


def get_rate_history(session: Session, user_id: int, currency_id: int) -> Sequence[ExchangeRate]:
    """A currency's rates in the user's current base currency, oldest first."""
    get_currency(session, user_id, currency_id)
    statement = (
        select(ExchangeRate)
        .where(
            ExchangeRate.currency_id == currency_id,
            ExchangeRate.quote_currency_id == _base_currency_id(session, user_id),
        )
        .order_by(ExchangeRate.rate_date, ExchangeRate.id)
    )
    return session.scalars(statement).all()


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
    base_currency_id = _base_currency_id(session, user_id)
    if base_currency_id is not None:
        record_rate(session, db_currency, base_currency_id, db_currency.exchange_rate, utcnow().date())
    return db_currency


def update_currency(session: Session, user_id: int, currency_id: int, currency_update: CurrencyUpdate) -> Currency:
    """Update a currency."""
    db_currency: Currency = get_currency(session, user_id, currency_id)
    validate_currency_data_duplicates(session, user_id, currency_update, currency_id)
    update_data: dict = currency_update.model_dump(exclude_unset=True)

    if currency_id == _base_currency_id(session, user_id):
        # Prevent updating exchange rate of User's base currency
        if "exchange_rate" in update_data and update_data["exchange_rate"] != Decimal("1.0"):
            raise InvalidInputError("Base currency exchange rate must remain 1.0")

        # Prevent changing user's base currency to custom currency
        if "is_custom" in update_data and update_data["is_custom"] is True:
            raise InvalidInputError("Base currency cannot be changed to custom currency")

    # A non-custom currency is frozen once incomes, expenses or bank accounts use it, except for its rate: a new rate
    # is added to the history and applies from today, so it does not change amounts already recorded.
    new_rate = update_data.pop("exchange_rate", None)
    if (
        update_data
        and not db_currency.is_custom
        and (
            has_related(session, Currency.incomes, db_currency.id)
            or has_related(session, Currency.expenses, db_currency.id)
            or has_related(session, Currency.bank_accounts, db_currency.id)
        )
    ):
        raise InvalidInputError("Currency cannot be modified as it has linked transactions, accounts, or expenses.")

    apply_update(db_currency, update_data)
    db_currency.updated_at = utcnow()
    base_currency_id = _base_currency_id(session, user_id)
    if new_rate is not None:
        if currency_id == base_currency_id or base_currency_id is None:
            db_currency.exchange_rate = new_rate
        else:
            record_rate(session, db_currency, base_currency_id, new_rate, utcnow().date())
    return db_currency


def delete_currency(session: Session, user_id: int, currency_id: int) -> None:
    """Delete a currency."""
    currency = get_currency(session, user_id, currency_id)

    if currency.id == _base_currency_id(session, user_id):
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

    if has_related(session, Currency.liabilities, currency.id):
        raise InvalidInputError("Cannot delete currency that has associated liabilities")

    session.delete(currency)


def update_currency_rates(session: Session, user_id: int, bulk_update: CurrencyBulkRateUpdate) -> list[Currency]:
    """
    Record exchange rates for multiple currencies, from `bulk_update.rate_date` (default: today) on.
    Excludes base and custom currencies.
    """
    base_currency_id = _base_currency_id(session, user_id)
    if base_currency_id is None:
        return []

    # Get all non-custom, non-base currencies for the user
    statement = select(Currency).where(
        Currency.user_id == user_id,
        Currency.is_custom == False,  # noqa: E712 (SQL expression)
        Currency.id != base_currency_id,
    )
    eligible_currencies = session.scalars(statement).all()
    eligible_map = {c.iso_code: c for c in eligible_currencies}

    rate_date = bulk_update.rate_date or utcnow().date()
    updated_currencies = []

    for update in bulk_update.updates:
        if update.iso_code in eligible_map:
            db_currency = eligible_map[update.iso_code]
            record_rate(session, db_currency, base_currency_id, update.exchange_rate, rate_date)
            updated_currencies.append(db_currency)

    return updated_currencies

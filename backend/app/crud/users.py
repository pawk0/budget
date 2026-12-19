from collections.abc import Mapping
from decimal import Decimal
from typing import Any

from sqlalchemy import case, func, select, update
from sqlalchemy.orm import Session

from ..config import DEFAULT_CURRENCY_ISO_CODE, DEFAULT_CURRENCY_NAME
from ..exceptions import InvalidInputError
from ..models.currency import Currency
from ..models.income import IncomeCategory
from ..models.liability import LiabilityCategory
from ..models.product import ProductCategory
from ..models.user import User
from ..schemas.user import UserCreate, UserUpdate
from ..security import get_password_hash
from ..utils import utcnow
from .common import apply_update, get_owned
from .currencies import derive_rates_for_new_base

# The categories every new user starts with, so that their first income, expense or liability has one to choose from.
# They are the user's own from then on, to rename, rearrange or delete. Each top-level name maps to its subcategories'.
DEFAULT_INCOME_CATEGORIES: Mapping[str, tuple[str, ...]] = {
    "Salary": (),
    "Freelance": (),
    "Interest and dividends": (),
    "Gifts": (),
    "Sales": (),
    "Other": (),
}
DEFAULT_PRODUCT_CATEGORIES: Mapping[str, tuple[str, ...]] = {
    "Food": ("Groceries", "Eating out"),
    "Home": ("Rent", "Utilities", "Household goods"),
    "Transport": ("Fuel", "Public transport"),
    "Health": (),
    "Clothing": (),
    "Leisure": (),
    "Other": (),
}
DEFAULT_LIABILITY_CATEGORIES: tuple[str, ...] = ("Mortgage", "Car loan", "Cash loan", "Credit card", "Instalment plan")


def get_user_by_login(session: Session, login: str) -> User | None:
    """Get user by login."""
    statement = select(User).where(User.login == login.lower())
    return session.scalars(statement).first()


def build_default_currency(user_id: int) -> Currency:
    """The base currency every new user starts with (not yet added to a session)."""
    return Currency(
        name=DEFAULT_CURRENCY_NAME,
        iso_code=DEFAULT_CURRENCY_ISO_CODE,
        exchange_rate=Decimal("1.0"),
        user_id=user_id,
        is_custom=False,
    )


def build_default_categories(user_id: int) -> list[IncomeCategory | ProductCategory | LiabilityCategory]:
    """The categories every new user starts with (not yet added to a session); subcategories come with their parents."""
    income = [
        IncomeCategory(
            user_id=user_id, name=name, subcategories=[IncomeCategory(user_id=user_id, name=sub) for sub in subs]
        )
        for name, subs in DEFAULT_INCOME_CATEGORIES.items()
    ]
    product = [
        ProductCategory(
            user_id=user_id, name=name, subcategories=[ProductCategory(user_id=user_id, name=sub) for sub in subs]
        )
        for name, subs in DEFAULT_PRODUCT_CATEGORIES.items()
    ]
    liability = [LiabilityCategory(user_id=user_id, name=name) for name in DEFAULT_LIABILITY_CATEGORIES]
    return [*income, *product, *liability]


def create_user(session: Session, user: UserCreate) -> User:
    """Create a new user with the default currency and categories, in the caller's transaction."""
    # Check if user exists
    if get_user_by_login(session, user.login):
        raise InvalidInputError("Username already registered")

    # Create user without base currency
    db_user = User(
        login=user.login,
        password_hash=get_password_hash(user.password),
    )
    session.add(db_user)
    session.flush()
    # Create default currency
    default_currency = build_default_currency(db_user.id)
    session.add(default_currency)

    # Update user with base currency
    db_user.base_currency = default_currency
    session.add_all(build_default_categories(db_user.id))

    return db_user


def update_user(session: Session, user_update: UserUpdate, db_user: User) -> User:
    update_data: dict[str, Any] = user_update.model_dump(exclude_unset=True)

    # Check if user with updated login exists
    if (
        "login" in update_data
        and update_data["login"] != db_user.login
        and get_user_by_login(session, update_data["login"])
    ):
        raise InvalidInputError("Username already registered")

    if "base_currency_id" in update_data and update_data["base_currency_id"] != db_user.base_currency_id:
        new_base_currency = get_owned(
            session, Currency, db_user.id, update_data["base_currency_id"], "Currency not found"
        )

        # Prevent setting custom currency as User's base
        if new_base_currency.is_custom:
            raise InvalidInputError("Custom currency cannot be a Base Currency")

        # Rate history in the new base, so recorded amounts keep converting at the rates of their day
        if db_user.base_currency is not None:
            derive_rates_for_new_base(session, db_user.id, db_user.base_currency, new_base_currency)

        # Recalculate exchange rates of all user currencies
        new_base_currency_rate_to_old = new_base_currency.exchange_rate

        # We need to perform the same rounding in the database as in Python.
        # SQLite's ROUND function doesn't support ROUND_HALF_UP (it rounds to nearest, even for .5)
        # However, for performance we'll use a single update statement.
        # If perfect precision is required and SQLite doesn't support the rounding mode,
        # we might have to use bulk_update_mappings correctly.

        # Recalculate all currencies' exchange rates in a single query
        # SQLite's ROUND function (and most SQL) rounds to nearest even, not HALF_UP.
        # Given the 8 decimal places and the context, standard SQL rounding is acceptable here
        # to gain significant performance and avoid N+1 issues or bulk_update_mappings overhead.
        session.execute(
            update(Currency)
            .where(Currency.user_id == db_user.id)
            .values(
                exchange_rate=case(
                    (Currency.id == new_base_currency.id, Decimal("1.0")),
                    else_=func.round(Currency.exchange_rate / new_base_currency_rate_to_old, 8),
                ),
                updated_at=utcnow(),
            )
        )
        # Expire all objects to ensure session consistency
        session.expire_all()

    apply_update(db_user, update_data)

    session.add(db_user)
    return db_user

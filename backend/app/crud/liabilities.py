from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from ..exceptions import InvalidInputError
from ..models import Currency, Liability, LiabilityCategory, Product
from ..schemas import LiabilityCreate, LiabilityUpdate
from .common import apply_update, get_owned, has_related, is_updating, require_ref, updated_value


def get_liability(session: Session, user_id: int, liability_id: int) -> Liability:
    """Get a specific liability by ID for a user."""
    return get_owned(
        session,
        Liability,
        user_id,
        liability_id,
        "Liability not found",
        undefer(Liability.total_disbursed),
        undefer(Liability.total_repaid),
    )


def get_liabilities(session: Session, user_id: int) -> Sequence[Liability]:
    """Get all liabilities for a user."""
    # The totals are computed in the same query.
    statement = (
        select(Liability)
        .where(Liability.user_id == user_id)
        .options(undefer(Liability.total_disbursed), undefer(Liability.total_repaid))
    )
    return session.scalars(statement).all()


def validate_liability_data(
    session: Session, user_id: int, liability_category_id: int, transaction_currency_id: int, product_id: int | None
) -> None:
    """Validate category, currency and product belong to user."""
    require_ref(session, LiabilityCategory, user_id, liability_category_id, "liability category")
    require_ref(session, Currency, user_id, transaction_currency_id, "currency")
    if product_id is not None:
        require_ref(session, Product, user_id, product_id, "product")


def create_liability(session: Session, user_id: int, liability: LiabilityCreate) -> Liability:
    """Create a new liability for a user."""
    validate_liability_data(
        session, user_id, liability.liability_category_id, liability.transaction_currency_id, liability.product_id
    )

    db_liability = Liability(user_id=user_id, **liability.model_dump())
    session.add(db_liability)
    return db_liability


def update_liability(session: Session, user_id: int, liability_id: int, liability_update: LiabilityUpdate) -> Liability:
    """Update a liability."""
    db_liability = get_liability(session, user_id, liability_id)

    if is_updating(liability_update, "liability_category_id", "transaction_currency_id", "product_id"):
        validate_liability_data(
            session,
            user_id,
            updated_value(liability_update, db_liability, "liability_category_id"),
            updated_value(liability_update, db_liability, "transaction_currency_id"),
            updated_value(liability_update, db_liability, "product_id"),  # may be set back to null
        )

    # Linked expenses and incomes must be in the liability's currency (their amounts are added as they are).
    new_currency_id = updated_value(liability_update, db_liability, "transaction_currency_id")
    if new_currency_id != db_liability.transaction_currency_id and (
        has_related(session, Liability.expenses, db_liability.id)
        or has_related(session, Liability.incomes, db_liability.id)
    ):
        raise InvalidInputError("Cannot change the currency of a liability that has linked expenses or incomes")

    apply_update(db_liability, liability_update)
    return db_liability


def delete_liability(session: Session, user_id: int, liability_id: int) -> None:
    """Delete a liability."""
    db_liability = get_liability(session, user_id, liability_id)
    session.delete(db_liability)

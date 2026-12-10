from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from ..enums import AccountKind
from ..exceptions import InvalidInputError
from ..models.bank_account import BankAccount
from ..models.liability import Liability, LiabilityCategory
from ..models.product import Product
from ..schemas.liability import LiabilityCreate, LiabilityUpdate
from .common import apply_update, get_owned, is_updating, require_ref, updated_value

TOTALS = (undefer(Liability.total_borrowed), undefer(Liability.total_repaid))


def get_liability(session: Session, user_id: int, liability_id: int) -> Liability:
    """Get a specific liability by ID for a user."""
    return get_owned(session, Liability, user_id, liability_id, "Liability not found", *TOTALS)


def get_liabilities(session: Session, user_id: int) -> Sequence[Liability]:
    """Get all liabilities for a user."""
    # The totals are computed in the same query.
    statement = select(Liability).where(Liability.user_id == user_id).options(*TOTALS)
    return session.scalars(statement).all()


def validate_liability_data(
    session: Session,
    user_id: int,
    bank_account_id: int,
    liability_category_id: int,
    product_id: int | None,
    liability_id: int | None = None,
) -> None:
    """Validate the references belong to user, and that the account is a LOAN account no other liability uses.

    `liability_id` is the liability being updated (None when creating).
    """
    account = require_ref(session, BankAccount, user_id, bank_account_id, "bank account")
    require_ref(session, LiabilityCategory, user_id, liability_category_id, "liability category")
    if product_id is not None:
        require_ref(session, Product, user_id, product_id, "product")

    if account.kind != AccountKind.LOAN:
        raise InvalidInputError("A liability's bank account must be a loan account")
    if account.liability is not None and account.liability.id != liability_id:
        raise InvalidInputError("This loan account already belongs to another liability")


def create_liability(session: Session, user_id: int, liability: LiabilityCreate) -> Liability:
    """Create a new liability for a user."""
    validate_liability_data(
        session, user_id, liability.bank_account_id, liability.liability_category_id, liability.product_id
    )

    db_liability = Liability(user_id=user_id, **liability.model_dump())
    session.add(db_liability)
    return db_liability


def update_liability(session: Session, user_id: int, liability_id: int, liability_update: LiabilityUpdate) -> Liability:
    """Update a liability."""
    db_liability = get_liability(session, user_id, liability_id)

    if is_updating(liability_update, "bank_account_id", "liability_category_id", "product_id"):
        validate_liability_data(
            session,
            user_id,
            updated_value(liability_update, db_liability, "bank_account_id"),
            updated_value(liability_update, db_liability, "liability_category_id"),
            updated_value(liability_update, db_liability, "product_id"),  # may be set back to null
            liability_id=db_liability.id,
        )

    apply_update(db_liability, liability_update)
    return db_liability


def delete_liability(session: Session, user_id: int, liability_id: int) -> None:
    """Delete a liability. Its loan account and the account's records stay."""
    db_liability = get_liability(session, user_id, liability_id)
    session.delete(db_liability)

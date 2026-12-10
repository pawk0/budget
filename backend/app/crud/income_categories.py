from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError
from ..models.income import IncomeCategory
from ..schemas.income_category import IncomeCategoryCreate, IncomeCategoryUpdate
from .common import apply_update, get_owned, has_related, is_updating, validate_category_tree

LABEL = "Income category"


def get_income_category(session: Session, user_id: int, category_id: int) -> IncomeCategory:
    """Get a specific income category by ID for a user."""
    return get_owned(session, IncomeCategory, user_id, category_id, f"{LABEL} not found")


def get_income_categories(session: Session, user_id: int) -> Sequence[IncomeCategory]:
    """Get all income categories for a user."""
    return session.scalars(select(IncomeCategory).where(IncomeCategory.user_id == user_id)).all()


def create_income_category(session: Session, user_id: int, category: IncomeCategoryCreate) -> IncomeCategory:
    """Create a new income category for a user."""
    validate_category_tree(session, IncomeCategory, user_id, LABEL, name=category.name, parent_id=category.parent_id)

    db_category = IncomeCategory(user_id=user_id, **category.model_dump())
    session.add(db_category)
    return db_category


def update_income_category(
    session: Session, user_id: int, category_id: int, category_update: IncomeCategoryUpdate
) -> IncomeCategory:
    """Update an income category."""
    db_category = get_income_category(session, user_id, category_id)

    if is_updating(category_update, "name", "parent_id"):
        validate_category_tree(
            session,
            IncomeCategory,
            user_id,
            LABEL,
            name=category_update.name,
            category_id=category_id,
            parent_id=category_update.parent_id,
        )

    apply_update(db_category, category_update)
    return db_category


def delete_income_category(session: Session, user_id: int, category_id: int) -> None:
    """Delete an income category.

    This will fail if the category has any associated incomes or subcategories.
    """
    db_category = get_income_category(session, user_id, category_id)

    if has_related(session, IncomeCategory.incomes, db_category.id):
        raise InvalidInputError("Cannot delete income category that has associated incomes")

    if has_related(session, IncomeCategory.subcategories, db_category.id):
        raise InvalidInputError("Cannot delete income category that has subcategories")

    session.delete(db_category)

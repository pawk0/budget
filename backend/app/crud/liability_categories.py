from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError
from ..models.liability import LiabilityCategory
from ..schemas.liability_category import LiabilityCategoryCreate, LiabilityCategoryUpdate
from .common import apply_update, ensure_unique, get_owned, has_related

DUPLICATE_NAME = "Liability category with this name already exists"


def get_liability_category(session: Session, user_id: int, category_id: int) -> LiabilityCategory:
    """Get a specific liability category by ID for a user."""
    return get_owned(session, LiabilityCategory, user_id, category_id, "Liability category not found")


def get_liability_categories(session: Session, user_id: int) -> Sequence[LiabilityCategory]:
    """Get all liability categories for a user."""
    return session.scalars(select(LiabilityCategory).where(LiabilityCategory.user_id == user_id)).all()


def create_liability_category(session: Session, user_id: int, category: LiabilityCategoryCreate) -> LiabilityCategory:
    """Create a new liability category for a user."""
    ensure_unique(session, LiabilityCategory, user_id, DUPLICATE_NAME, name=category.name)

    db_category = LiabilityCategory(user_id=user_id, **category.model_dump())
    session.add(db_category)
    return db_category


def update_liability_category(
    session: Session, user_id: int, category_id: int, category_update: LiabilityCategoryUpdate
) -> LiabilityCategory:
    """Update a liability category."""
    db_category = get_liability_category(session, user_id, category_id)

    if category_update.name is not None:
        ensure_unique(
            session, LiabilityCategory, user_id, DUPLICATE_NAME, exclude_id=category_id, name=category_update.name
        )

    apply_update(db_category, category_update)
    return db_category


def delete_liability_category(session: Session, user_id: int, category_id: int) -> None:
    """Delete a liability category.

    This will fail if the category has any associated liabilities.
    """
    db_category = get_liability_category(session, user_id, category_id)

    if has_related(session, LiabilityCategory.liabilities, db_category.id):
        raise InvalidInputError("Cannot delete liability category that has associated liabilities")

    session.delete(db_category)

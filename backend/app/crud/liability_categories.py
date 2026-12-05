from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlmodel import Session, select

from ..models import LiabilityCategory
from ..schemas import LiabilityCategoryCreate, LiabilityCategoryUpdate


def get_liability_category(session: Session, user_id: int, category_id: int) -> LiabilityCategory:
    """Get a specific liability category by ID for a user."""
    statement = select(LiabilityCategory).where(
        LiabilityCategory.user_id == user_id,
        LiabilityCategory.id == category_id
    )
    category = session.exec(statement).first()

    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Liability category not found"
        )
    return category


def get_liability_categories(session: Session, user_id: int) -> Sequence[LiabilityCategory]:
    """Get all liability categories for a user."""
    statement = select(LiabilityCategory).where(
        LiabilityCategory.user_id == user_id
    )

    categories = session.exec(statement).all()
    return categories


def create_liability_category(
        session: Session,
        user_id: int,
        category: LiabilityCategoryCreate
) -> LiabilityCategory:
    """Create a new liability category for a user."""

    # Check if category with same name exists
    statement = select(LiabilityCategory).where(
        LiabilityCategory.user_id == user_id,
        LiabilityCategory.name == category.name
    )
    existing = session.exec(statement).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Liability category with this name already exists"
        )

    db_category = LiabilityCategory(
        user_id=user_id,
        **category.model_dump()
    )
    session.add(db_category)
    return db_category


def update_liability_category(
        session: Session,
        user_id: int,
        category_id: int,
        category_update: LiabilityCategoryUpdate
) -> LiabilityCategory:
    """Update a liability category."""

    # Get the database model
    db_category = get_liability_category(session, user_id, category_id)

    # Check if update would create a duplicate name
    if category_update.name:
        statement = select(LiabilityCategory).where(
            LiabilityCategory.user_id == user_id,
            LiabilityCategory.id != category_id,
            LiabilityCategory.name == category_update.name
        )
        existing = session.exec(statement).first()

        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Liability category with this name already exists"
            )

    # Update fields
    update_data = category_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_category, key, value)

    session.add(db_category)
    return db_category


def delete_liability_category(session: Session, user_id: int, category_id: int):
    """Delete a liability category.

    This will fail if the category has any associated liabilities.
    """
    db_category = get_liability_category(session, user_id, category_id)

    # Check if category has any liabilities
    if db_category.liabilities:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete liability category that has associated liabilities"
        )

    session.delete(db_category)

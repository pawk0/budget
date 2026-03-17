from typing import Sequence

from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models import IncomeCategory
from ..schemas import IncomeCategoryCreate, IncomeCategoryUpdate


def get_income_category(session: Session, user_id: int, category_id: int) -> IncomeCategory:
    """Get a specific income category by ID for a user."""
    statement = select(IncomeCategory).where(
        IncomeCategory.user_id == user_id,
        IncomeCategory.id == category_id
    )
    category = session.exec(statement).first()

    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Income category not found"
        )
    return category


def get_income_categories(session: Session, user_id: int) -> Sequence[IncomeCategory]:
    """Get all income categories for a user."""
    statement = select(IncomeCategory).where(
        IncomeCategory.user_id == user_id
    )

    categories = session.exec(statement).all()
    return categories


def create_income_category(
        session: Session,
        user_id: int,
        category: IncomeCategoryCreate
) -> IncomeCategory:
    """Create a new income category for a user."""

    # Check if category with same name exists
    statement = select(IncomeCategory).where(
        IncomeCategory.user_id == user_id,
        IncomeCategory.name == category.name
    )
    existing = session.exec(statement).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Income category with this name already exists"
        )

    if category.parent_id is not None:
        # Check if parent exists and belongs to user
        parent_statement = select(IncomeCategory).where(
            IncomeCategory.user_id == user_id,
            IncomeCategory.id == category.parent_id
        )
        parent = session.exec(parent_statement).first()
        if not parent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Parent income category not found"
            )

    db_category = IncomeCategory(
        user_id=user_id,
        **category.model_dump()
    )
    session.add(db_category)
    return db_category


def update_income_category(
        session: Session,
        user_id: int,
        category_id: int,
        category_update: IncomeCategoryUpdate
) -> IncomeCategory:
    """Update an income category."""

    # Get the database model
    db_category = get_income_category(session, user_id, category_id)

    # Check if update would create a duplicate name
    if category_update.name:
        statement = select(IncomeCategory).where(
            IncomeCategory.user_id == user_id,
            IncomeCategory.id != category_id,
            IncomeCategory.name == category_update.name
        )
        existing = session.exec(statement).first()

        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Income category with this name already exists"
            )

    update_data = category_update.model_dump(exclude_unset=True)

    # If parent_id is being updated
    if "parent_id" in update_data:
        new_parent_id = update_data["parent_id"]
        if new_parent_id is not None:
            if new_parent_id == category_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Income category cannot be its own parent"
                )

            # Check if parent exists and belongs to user
            parent_statement = select(IncomeCategory).where(
                IncomeCategory.user_id == user_id,
                IncomeCategory.id == new_parent_id
            )
            parent = session.exec(parent_statement).first()
            if not parent:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Parent income category not found"
                )

            # Check for circular reference
            current_parent = parent
            while current_parent is not None:
                if current_parent.id == category_id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Cannot create a circular reference in subcategories"
                    )
                if current_parent.parent_id is not None:
                    current_parent = get_income_category(session, user_id, current_parent.parent_id)
                else:
                    current_parent = None

    # Update fields
    for key, value in update_data.items():
        setattr(db_category, key, value)

    session.add(db_category)
    return db_category


def delete_income_category(session: Session, user_id: int, category_id: int):
    """Delete an income category.
    
    This will fail if the category has any associated incomes or subcategories.
    """
    db_category = get_income_category(session, user_id, category_id)

    # Check if category has any incomes
    if db_category.incomes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete income category that has associated incomes"
        )

    # Check if category has any subcategories
    if db_category.subcategories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete income category that has subcategories"
        )

    session.delete(db_category)

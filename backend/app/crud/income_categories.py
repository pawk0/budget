from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlmodel import Session, select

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


def _validate_income_category_data(
        session: Session,
        user_id: int,
        name: str | None = None,
        category_id: int | None = None,
        parent_id: int | None = None
) -> None:
    """Validate income category data for creation or update."""

    # Check if category with same name exists
    if name is not None:
        statement = select(IncomeCategory).where(
            IncomeCategory.user_id == user_id,
            IncomeCategory.name == name
        )
        if category_id is not None:
            statement = statement.where(IncomeCategory.id != category_id)

        existing = session.exec(statement).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Income category with this name already exists"
            )

    # Validate parent_id
    if parent_id is not None:
        if category_id is not None and parent_id == category_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Income category cannot be its own parent"
            )

        # Check if parent exists and belongs to user
        parent_statement = select(IncomeCategory).where(
            IncomeCategory.user_id == user_id,
            IncomeCategory.id == parent_id
        )
        parent = session.exec(parent_statement).first()
        if not parent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Parent income category not found"
            )

        # Check for circular reference
        if category_id is not None:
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


def create_income_category(
        session: Session,
        user_id: int,
        category: IncomeCategoryCreate
) -> IncomeCategory:
    """Create a new income category for a user."""

    _validate_income_category_data(
        session=session,
        user_id=user_id,
        name=category.name,
        parent_id=category.parent_id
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

    update_data = category_update.model_dump(exclude_unset=True)

    # Validate name and parent if they are being updated
    if "name" in update_data or "parent_id" in update_data:
        _validate_income_category_data(
            session=session,
            user_id=user_id,
            name=update_data.get("name"),
            category_id=category_id,
            parent_id=update_data.get("parent_id")
        )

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

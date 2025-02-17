from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import IncomeCategory
from ..schemas import IncomeCategoryCreate, IncomeCategoryResponse, IncomeCategoryUpdate

def get_income_category(session: Session, user_id: int, category_id: int) -> IncomeCategoryResponse:
    """Get a specific income category by ID for a user."""
    category = session.exec(
        select(IncomeCategory).where(
            IncomeCategory.user_id == user_id,
            IncomeCategory.id == category_id
        )
    ).first()
    
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Income category not found"
        )
    return IncomeCategoryResponse.model_validate(category)

def get_income_categories(session: Session, user_id: int) -> List[IncomeCategoryResponse]:
    """Get all income categories for a user."""
    categories = session.exec(
        select(IncomeCategory).where(IncomeCategory.user_id == user_id)
    ).all()
    return [IncomeCategoryResponse.model_validate(category) for category in categories]

def create_income_category(
    session: Session,
    user_id: int,
    category: IncomeCategoryCreate
) -> IncomeCategoryResponse:
    """Create a new income category for a user."""
    # Check if category with same name exists
    existing = session.exec(
        select(IncomeCategory).where(
            IncomeCategory.user_id == user_id,
            IncomeCategory.name == category.name
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Income category with this name already exists"
        )
    
    db_category = IncomeCategory(
        user_id=user_id,
        **category.model_dump()
    )
    session.add(db_category)
    session.commit()
    session.refresh(db_category)
    return IncomeCategoryResponse.model_validate(db_category)

def update_income_category(
    session: Session,
    user_id: int,
    category_id: int,
    category_update: IncomeCategoryUpdate
) -> IncomeCategoryResponse:
    """Update an income category."""
    # Get the database model
    db_category = session.exec(
        select(IncomeCategory).where(
            IncomeCategory.user_id == user_id,
            IncomeCategory.id == category_id
        )
    ).first()
    
    if not db_category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Income category not found"
        )
    
    # Check if update would create a duplicate name
    if category_update.name:
        existing = session.exec(
            select(IncomeCategory).where(
                IncomeCategory.user_id == user_id,
                IncomeCategory.id != category_id,
                IncomeCategory.name == category_update.name
            )
        ).first()
        
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Income category with this name already exists"
            )
    
    # Update fields
    update_data = category_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_category, key, value)
    
    session.add(db_category)
    session.commit()
    session.refresh(db_category)
    return IncomeCategoryResponse.model_validate(db_category)

def delete_income_category(session: Session, user_id: int, category_id: int) -> None:
    """Delete an income category.
    
    This will fail if the category has any associated incomes.
    """
    db_category = get_income_category(session, user_id, category_id)
    
    # Check if category has any incomes
    if db_category.incomes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete income category that has associated incomes"
        )
    
    session.delete(db_category)
    session.commit() 
from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import IncomeCategory
from ..schemas.schemas import IncomeCategoryCreate, IncomeCategoryUpdate

def get_income_category(session: Session, user_id: int, category_id: int) -> IncomeCategory:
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
    return category

def get_income_categories(session: Session, user_id: int) -> List[IncomeCategory]:
    """Get all income categories for a user."""
    return session.exec(
        select(IncomeCategory).where(IncomeCategory.user_id == user_id)
    ).all()

def create_income_category(
    session: Session,
    user_id: int,
    category: IncomeCategoryCreate
) -> IncomeCategory:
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
        name=category.name
    )
    session.add(db_category)
    session.commit()
    session.refresh(db_category)
    return db_category

def update_income_category(
    session: Session,
    user_id: int,
    category_id: int,
    category_update: IncomeCategoryUpdate
) -> IncomeCategory:
    """Update an income category."""
    db_category = get_income_category(session, user_id, category_id)
    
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
    return db_category

def delete_income_category(session: Session, user_id: int, category_id: int) -> None:
    """Delete an income category."""
    db_category = get_income_category(session, user_id, category_id)
    
    # Check if category has any incomes
    if db_category.incomes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete income category that has incomes"
        )
    
    session.delete(db_category)
    session.commit() 
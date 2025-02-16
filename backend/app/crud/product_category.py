from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import ProductCategory
from ..schemas.schemas import ProductCategoryCreate, ProductCategoryUpdate

def get_product_category(session: Session, user_id: int, category_id: int) -> ProductCategory:
    """Get a specific product category by ID for a user."""
    category = session.exec(
        select(ProductCategory).where(
            ProductCategory.user_id == user_id,
            ProductCategory.id == category_id
        )
    ).first()
    
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product category not found"
        )
    return category

def get_product_categories(session: Session, user_id: int) -> List[ProductCategory]:
    """Get all product categories for a user."""
    return session.exec(
        select(ProductCategory).where(ProductCategory.user_id == user_id)
    ).all()

def create_product_category(
    session: Session,
    user_id: int,
    category: ProductCategoryCreate
) -> ProductCategory:
    """Create a new product category for a user."""
    # Check if category with same name exists
    existing = session.exec(
        select(ProductCategory).where(
            ProductCategory.user_id == user_id,
            ProductCategory.name == category.name
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Product category with this name already exists"
        )
    
    db_category = ProductCategory(
        user_id=user_id,
        name=category.name
    )
    session.add(db_category)
    session.commit()
    session.refresh(db_category)
    return db_category

def update_product_category(
    session: Session,
    user_id: int,
    category_id: int,
    category_update: ProductCategoryUpdate
) -> ProductCategory:
    """Update a product category."""
    db_category = get_product_category(session, user_id, category_id)
    
    # Check if update would create a duplicate name
    if category_update.name:
        existing = session.exec(
            select(ProductCategory).where(
                ProductCategory.user_id == user_id,
                ProductCategory.id != category_id,
                ProductCategory.name == category_update.name
            )
        ).first()
        
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Product category with this name already exists"
            )
    
    # Update fields
    update_data = category_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_category, key, value)
    
    session.add(db_category)
    session.commit()
    session.refresh(db_category)
    return db_category

def delete_product_category(session: Session, user_id: int, category_id: int) -> None:
    """Delete a product category."""
    db_category = get_product_category(session, user_id, category_id)
    
    # Check if category has any products
    if db_category.products:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete product category that has products"
        )
    
    session.delete(db_category)
    session.commit() 
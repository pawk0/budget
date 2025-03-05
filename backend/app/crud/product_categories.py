from typing import Sequence

from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models import ProductCategory
from ..schemas import ProductCategoryCreate, ProductCategoryUpdate


def get_product_category(session: Session, user_id: int, category_id: int) -> ProductCategory:
    """Get a specific product category by ID for a user."""
    statement = select(ProductCategory).where(
        ProductCategory.user_id == user_id,
        ProductCategory.id == category_id
    )
    category = session.exec(statement).first()

    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product category not found"
        )
    return category


def get_product_categories(session: Session, user_id: int) -> Sequence[ProductCategory]:
    """Get all product categories for a user."""
    statement = select(ProductCategory).where(
        ProductCategory.user_id == user_id
    )
    return session.exec(statement).all()


def create_product_category(
        session: Session,
        user_id: int,
        category: ProductCategoryCreate
) -> ProductCategory:
    """Create a new product category for a user."""
    # Check if category with same name exists
    statement = select(ProductCategory).where(
        ProductCategory.user_id == user_id,
        ProductCategory.name == category.name
    )
    existing = session.exec(statement).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Product category with this name already exists"
        )

    db_category = ProductCategory(
        user_id=user_id,
        name=category.name,
        note=category.note
    )
    session.add(db_category)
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
        statement = select(ProductCategory).where(
            ProductCategory.user_id == user_id,
            ProductCategory.id != category_id,
            ProductCategory.name == category_update.name
        )
        existing = session.exec(statement).first()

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
    return db_category


def delete_product_category(session: Session, user_id: int, category_id: int):
    """Delete a product category."""
    db_category = get_product_category(session, user_id, category_id)

    # Check if category has any products
    if db_category.products:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete product category that has products"
        )

    session.delete(db_category)

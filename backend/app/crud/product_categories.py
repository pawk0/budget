from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlmodel import Session, select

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


def _validate_product_category_data(
        session: Session,
        user_id: int,
        name: str | None = None,
        category_id: int | None = None,
        parent_id: int | None = None
) -> None:
    """Validate product category data for creation or update."""

    # Check if category with same name exists
    if name is not None:
        statement = select(ProductCategory).where(
            ProductCategory.user_id == user_id,
            ProductCategory.name == name
        )
        if category_id is not None:
            statement = statement.where(ProductCategory.id != category_id)

        existing = session.exec(statement).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Product category with this name already exists"
            )

    # Validate parent_id
    if parent_id is not None:
        if category_id is not None and parent_id == category_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Product category cannot be its own parent"
            )

        # Check if parent exists and belongs to user
        parent_statement = select(ProductCategory).where(
            ProductCategory.user_id == user_id,
            ProductCategory.id == parent_id
        )
        parent = session.exec(parent_statement).first()
        if not parent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Parent product category not found"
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
                    current_parent = get_product_category(session, user_id, current_parent.parent_id)
                else:
                    current_parent = None


def create_product_category(
        session: Session,
        user_id: int,
        category: ProductCategoryCreate
) -> ProductCategory:
    """Create a new product category for a user."""

    _validate_product_category_data(
        session=session,
        user_id=user_id,
        name=category.name,
        parent_id=category.parent_id
    )

    db_category = ProductCategory(
        user_id=user_id,
        **category.model_dump()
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

    update_data = category_update.model_dump(exclude_unset=True)

    # Validate name and parent if they are being updated
    if "name" in update_data or "parent_id" in update_data:
        _validate_product_category_data(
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


def delete_product_category(session: Session, user_id: int, category_id: int):
    """Delete a product category."""
    db_category = get_product_category(session, user_id, category_id)

    # Check if category has any products
    if db_category.products:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete product category that has products"
        )

    # Check if category has any subcategories
    if db_category.subcategories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete product category that has subcategories"
        )

    session.delete(db_category)

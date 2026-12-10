from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError
from ..models.product import ProductCategory
from ..schemas.product_category import ProductCategoryCreate, ProductCategoryUpdate
from .common import apply_update, get_owned, has_related, is_updating, validate_category_tree

LABEL = "Product category"


def get_product_category(session: Session, user_id: int, category_id: int) -> ProductCategory:
    """Get a specific product category by ID for a user."""
    return get_owned(session, ProductCategory, user_id, category_id, f"{LABEL} not found")


def get_product_categories(session: Session, user_id: int) -> Sequence[ProductCategory]:
    """Get all product categories for a user."""
    return session.scalars(select(ProductCategory).where(ProductCategory.user_id == user_id)).all()


def create_product_category(session: Session, user_id: int, category: ProductCategoryCreate) -> ProductCategory:
    """Create a new product category for a user."""
    validate_category_tree(session, ProductCategory, user_id, LABEL, name=category.name, parent_id=category.parent_id)

    db_category = ProductCategory(user_id=user_id, **category.model_dump())
    session.add(db_category)
    return db_category


def update_product_category(
    session: Session, user_id: int, category_id: int, category_update: ProductCategoryUpdate
) -> ProductCategory:
    """Update a product category."""
    db_category = get_product_category(session, user_id, category_id)

    if is_updating(category_update, "name", "parent_id"):
        validate_category_tree(
            session,
            ProductCategory,
            user_id,
            LABEL,
            name=category_update.name,
            category_id=category_id,
            parent_id=category_update.parent_id,
        )

    apply_update(db_category, category_update)
    return db_category


def delete_product_category(session: Session, user_id: int, category_id: int) -> None:
    """Delete a product category."""
    db_category = get_product_category(session, user_id, category_id)

    if has_related(session, ProductCategory.products, db_category.id):
        raise InvalidInputError("Cannot delete product category that has products")

    if has_related(session, ProductCategory.subcategories, db_category.id):
        raise InvalidInputError("Cannot delete product category that has subcategories")

    session.delete(db_category)

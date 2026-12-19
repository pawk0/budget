from collections.abc import Sequence
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError
from ..models.product import Product
from ..schemas.page import NameSearchQuery
from ..schemas.product import ProductCreate, ProductUpdate
from .common import apply_update, get_owned, has_related, search_by_name
from .product_categories import get_product_category


def get_product(session: Session, user_id: int, product_id: int) -> Product:
    """Get a specific product by ID for a user."""
    return get_owned(session, Product, user_id, product_id, "Product not found")


def get_products(session: Session, user_id: int, query: NameSearchQuery) -> Sequence[Product]:
    """The user's products that match `query` by name or barcode, by name."""
    statement = select(Product).where(Product.user_id == user_id)
    return session.scalars(search_by_name(statement, Product.name, query, Product.barcode)).all()


def check_product_exists(
    session: Session,
    user_id: int,
    name: str,
    barcode: str | None,
    package_size: Decimal,
    unit: str,
    exclude_product_id: int | None = None,
) -> bool:
    """
    Check if a product with the same identifying characteristics exists.
    A product is considered a duplicate if it has:
    - Same name AND same package_size AND same unit, OR
    - [Not NULL barcode] Same barcode AND same package_size AND same unit
    """

    # Condition for name uniqueness
    name_condition = (
        (Product.user_id == user_id)
        & (Product.name == name)
        & (Product.package_size == package_size)
        & (Product.unit == unit)
    )

    # Condition for barcode uniqueness
    if barcode is not None:
        barcode_condition = (
            (Product.user_id == user_id)
            & (Product.barcode == barcode)
            & (Product.package_size == package_size)
            & (Product.unit == unit)
        )

        # noinspection PyRedundantParentheses
        query = select(Product).where((name_condition) | (barcode_condition))
    else:
        query = select(Product).where(name_condition)

    if exclude_product_id:
        query = query.where(Product.id != exclude_product_id)

    existing = session.scalars(query).first()
    return existing is not None


def create_product(session: Session, user_id: int, product: ProductCreate) -> Product:
    """Create a new product for a user."""
    # Validate product category
    get_product_category(session, user_id, product.product_category_id)

    # Explicitly handle None barcode
    barcode = product.barcode

    # Check if product with same identifying characteristics exists
    if check_product_exists(session, user_id, product.name, barcode, product.package_size, product.unit):
        raise InvalidInputError(
            "A product with the same name/barcode, package size, and unit already exists for this user."
        )

    db_product = Product(user_id=user_id, barcode=barcode, **product.model_dump(exclude={"barcode"}))
    session.add(db_product)
    return db_product


def update_product(session: Session, user_id: int, product_id: int, product_update: ProductUpdate) -> Product:
    """Update a product."""
    db_product = get_product(session, user_id, product_id)

    # Validate product category if updated
    if product_update.product_category_id is not None:
        get_product_category(session, user_id, product_update.product_category_id)

    # Get updated values or existing ones
    update_data = product_update.model_dump(exclude_unset=True)

    name = update_data.get("name", db_product.name)
    barcode = update_data.get("barcode", db_product.barcode)
    package_size = update_data.get("package_size", db_product.package_size)
    unit = update_data.get("unit", db_product.unit)

    # Check for duplicates with NULL handling
    if check_product_exists(session, user_id, name, barcode, package_size, unit, exclude_product_id=product_id):
        raise InvalidInputError("Updated values conflict with existing product.")

    apply_update(db_product, update_data)
    return db_product


def delete_product(session: Session, user_id: int, product_id: int) -> None:
    """Delete a product."""
    db_product = get_product(session, user_id, product_id)

    # Check if product has any expense items
    if has_related(session, Product.expense_items, db_product.id):
        raise InvalidInputError("Cannot delete product that has associated expense items")

    session.delete(db_product)

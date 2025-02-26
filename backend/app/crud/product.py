from decimal import Decimal
from typing import Optional, Sequence

from sqlmodel import Session, select
from fastapi import HTTPException, status

from . import get_product_category
from ..models import Product
from ..schemas import ProductCreate, ProductUpdate


def get_product(session: Session, user_id: int, product_id: int) -> Product:
    """Get a specific product by ID for a user."""
    statement = select(Product).where(
        Product.user_id == user_id,
        Product.id == product_id
    )
    product = session.exec(statement).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found"
        )
    return product


def get_products(session: Session, user_id: int) -> Sequence[Product]:
    """Get all products for a user."""
    statement = select(Product).where(
        Product.user_id == user_id
    )
    return session.exec(statement).all()


def check_product_exists(
        session: Session,
        user_id: int,
        name: str,
        barcode: Optional[str],
        package_size: Decimal,
        unit: str,
        exclude_product_id: Optional[int] = None
) -> bool:
    """
    Check if a product with the same identifying characteristics exists.
    A product is considered a duplicate if it has:
    - Same name AND same package_size AND same unit, OR
    - [Not NULL barcode] Same barcode AND same package_size AND same unit
    """

    # Condition for name uniqueness
    name_condition = (
            (Product.user_id == user_id) &
            (Product.name == name) &
            (Product.package_size == package_size) &
            (Product.unit == unit)
    )

    # Condition for barcode uniqueness
    if barcode is not None:
        barcode_condition = (
                (Product.user_id == user_id) &
                (Product.barcode == barcode) &
                (Product.package_size == package_size) &
                (Product.unit == unit)
        )
    else:

        # `(Product.barcode == None)` == `(Product.barcode.is_(None))`
        # Python `is` operator cannot be overloaded by sqlalchemy.
        # noinspection PyComparisonWithNone
        barcode_condition = (
                (Product.user_id == user_id) &
                (Product.barcode == None) &
                (Product.package_size == package_size) &
                (Product.unit == unit)
        )

    # noinspection PyRedundantParentheses
    query = select(Product).where(
        ((name_condition) | (barcode_condition))
    )

    if exclude_product_id:
        query = query.where(Product.id != exclude_product_id)

    existing = session.exec(query).first()
    return existing is not None


def create_product(
        session: Session,
        user_id: int,
        product: ProductCreate
) -> Product:
    """Create a new product for a user."""
    # Validate product category
    get_product_category(session, user_id, product.product_category_id)

    # Explicitly handle None barcode
    barcode = product.barcode if product.barcode != "" else None

    # Check if product with same identifying characteristics exists
    if check_product_exists(
            session,
            user_id,
            product.name,
            barcode,  # Pass None if empty string
            product.package_size,
            product.unit
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A product with the same name/barcode, package size, and unit already exists for this user."
        )

    db_product = Product(
        user_id=user_id,
        barcode=barcode,  # Pass None if empty string
        **product.model_dump(exclude={"barcode"})
    )
    session.add(db_product)
    return db_product


def update_product(
        session: Session,
        user_id: int,
        product_id: int,
        product_update: ProductUpdate
) -> Product:
    """Update a product."""
    db_product = get_product(session, user_id, product_id)

    # Validate product category if updated
    if product_update.product_category_id:
        get_product_category(session, user_id, product_update.product_category_id)

    # Get updated values or existing ones
    update_data = product_update.model_dump(exclude_unset=True)

    name = update_data.get('name', db_product.name)
    barcode = update_data.get('barcode', db_product.barcode)
    package_size = update_data.get('package_size', db_product.package_size)
    unit = update_data.get('unit', db_product.unit)

    # Convert empty string to None for barcode
    if 'barcode' in update_data and barcode == "":
        barcode = None

    # Check for duplicates with NULL handling
    if check_product_exists(
            session,
            user_id,
            name,
            barcode,
            package_size,
            unit,
            exclude_product_id=product_id
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Updated values conflict with existing product."
        )

    # Apply updates
    for key, value in update_data.items():
        # Handle barcode empty string -> None conversion
        if key == 'barcode' and value == "":
            setattr(db_product, key, None)
        else:
            setattr(db_product, key, value)

    session.add(db_product)
    return db_product


def delete_product(session: Session, user_id: int, product_id: int) -> None:
    """Delete a product."""
    db_product = get_product(session, user_id, product_id)

    # Check if product has any expense items
    if db_product.expense_items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete product that has associated expense items"
        )

    session.delete(db_product)

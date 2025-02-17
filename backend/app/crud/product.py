from decimal import Decimal
from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import Product, ProductCategory
from ..schemas import ProductCreate, ProductResponse, ProductUpdate

def get_product(session: Session, user_id: int, product_id: int) -> Product:
    """Get a specific product by ID for a user."""
    product = session.exec(
        select(Product).where(
            Product.user_id == user_id,
            Product.id == product_id
        )
    ).first()
    
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found"
        )
    return product

def get_products(session: Session, user_id: int) -> List[Product]:
    """Get all products for a user."""
    return session.exec(
        select(Product).where(Product.user_id == user_id)
    ).all()

def validate_product_category(
    session: Session,
    user_id: int,
    category_id: int
) -> ProductCategory:
    """Validate product category belongs to user."""
    category = session.exec(
        select(ProductCategory).where(
            ProductCategory.user_id == user_id,
            ProductCategory.id == category_id
        )
    ).first()
    
    if not category:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid product category"
        )
    
    return category

def check_product_exists(
    session: Session,
    user_id: int,
    name: str,
    barcode: str,
    package_size: Decimal,
    unit: str,
    exclude_product_id: int = None
) -> bool:
    """
    Check if a product with the same identifying characteristics exists.
    A product is considered a duplicate if it has:
    - Same name AND same package_size AND same unit, OR
    - Same barcode AND same package_size AND same unit
    """
    query = select(Product).where(
        Product.user_id == user_id,
        (
            (
                (Product.name == name) &
                (Product.package_size == package_size) &
                (Product.unit == unit)
            ) |
            (
                (Product.barcode == barcode) &
                (Product.package_size == package_size) &
                (Product.unit == unit)
            )
        )
    )
    
    if exclude_product_id:
        query = query.where(Product.id != exclude_product_id)
    
    existing = session.exec(query).first()
    return existing is not None

def create_product(
    session: Session,
    user_id: int,
    product: ProductCreate
) -> ProductResponse:
    """Create a new product for a user."""
    # Validate product category
    validate_product_category(session, user_id, product.product_category_id)
    
    # Check if product with same identifying characteristics exists
    if check_product_exists(
        session,
        user_id,
        product.name,
        product.barcode,
        product.package_size,
        product.unit
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Product with this combination of name/barcode, package size, and unit already exists"
        )
    
    db_product = Product(
        user_id=user_id,
        **product.model_dump()
    )
    session.add(db_product)
    session.commit()
    session.refresh(db_product)
    return ProductResponse.model_validate(db_product)

def update_product(
    session: Session,
    user_id: int,
    product_id: int,
    product_update: ProductUpdate
) -> ProductResponse:
    """Update a product."""
    db_product = get_product(session, user_id, product_id)
    
    # Validate product category if it's being updated
    if product_update.product_category_id:
        validate_product_category(session, user_id, product_update.product_category_id)
    
    # Check if update would create a duplicate product
    if product_update.name or product_update.barcode or product_update.package_size or product_update.unit:
        # Get current values for fields that aren't being updated
        name = product_update.name or db_product.name
        barcode = product_update.barcode or db_product.barcode
        package_size = product_update.package_size or db_product.package_size
        unit = product_update.unit or db_product.unit
        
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
                detail="Product with this combination of name/barcode, package size, and unit already exists"
            )
    
    # Update fields
    update_data = product_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_product, key, value)
    
    session.add(db_product)
    session.commit()
    session.refresh(db_product)
    return ProductResponse.model_validate(db_product)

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
    session.commit() 
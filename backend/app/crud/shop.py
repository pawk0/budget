from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import Shop
from ..schemas import ShopCreate, ShopResponse, ShopUpdate

def get_shop(session: Session, user_id: int, shop_id: int) -> ShopResponse:
    """Get a specific shop by ID for a user."""
    shop = session.exec(
        select(Shop).where(
            Shop.user_id == user_id,
            Shop.id == shop_id
        )
    ).first()
    
    if not shop:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shop not found"
        )
    return ShopResponse.model_validate(shop)

def get_shops(session: Session, user_id: int) -> List[ShopResponse]:
    """Get all shops for a user."""
    shops = session.exec(
        select(Shop).where(Shop.user_id == user_id)
    ).all()
    return [ShopResponse.model_validate(shop) for shop in shops]

def create_shop(
    session: Session,
    user_id: int,
    shop: ShopCreate
) -> ShopResponse:
    """Create a new shop for a user."""
    # Check if shop with same name exists
    existing = session.exec(
        select(Shop).where(
            Shop.user_id == user_id,
            Shop.name == shop.name
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Shop with this name already exists"
        )
    
    db_shop = Shop(
        user_id=user_id,
        **shop.model_dump()
    )
    session.add(db_shop)
    session.commit()
    session.refresh(db_shop)
    return ShopResponse.model_validate(db_shop)

def update_shop(
    session: Session,
    user_id: int,
    shop_id: int,
    shop_update: ShopUpdate
) -> ShopResponse:
    """Update a shop."""
    # Get the database model
    db_shop = session.exec(
        select(Shop).where(
            Shop.user_id == user_id,
            Shop.id == shop_id
        )
    ).first()
    
    if not db_shop:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shop not found"
        )
    
    # Check if update would create a duplicate name
    if shop_update.name:
        existing = session.exec(
            select(Shop).where(
                Shop.user_id == user_id,
                Shop.id != shop_id,
                Shop.name == shop_update.name
            )
        ).first()
        
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Shop with this name already exists"
            )
    
    # Update fields
    update_data = shop_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_shop, key, value)
    
    session.add(db_shop)
    session.commit()
    session.refresh(db_shop)
    return ShopResponse.model_validate(db_shop)

def delete_shop(session: Session, user_id: int, shop_id: int) -> None:
    """Delete a shop.
    
    This will fail if the shop has any associated expenses.
    """
    db_shop = get_shop(session, user_id, shop_id)
    
    # Check if shop has any expenses
    if db_shop.expenses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete shop that has associated expenses"
        )
    
    session.delete(db_shop)
    session.commit() 
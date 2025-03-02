from typing import Sequence

from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models import Shop
from ..schemas import ShopCreate, ShopUpdate


def get_shop(session: Session, user_id: int, shop_id: int) -> Shop:
    """Get a specific shop by ID for a user."""
    statement = select(Shop).where(
        Shop.user_id == user_id,
        Shop.id == shop_id
    )
    shop = session.exec(statement).first()

    if not shop:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shop not found"
        )
    return shop


def get_shops(session: Session, user_id: int) -> Sequence[Shop]:
    """Get all shops for a user."""
    statement = select(Shop).where(
        Shop.user_id == user_id
    )
    shops = session.exec(statement).all()
    return shops


def create_shop(
        session: Session,
        user_id: int,
        shop: ShopCreate
) -> Shop:
    """Create a new shop for a user."""
    # Check if shop with same name exists
    statement = select(Shop).where(
        Shop.user_id == user_id,
        Shop.name == shop.name
    )
    existing = session.exec(statement).first()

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
    return db_shop


def update_shop(
        session: Session,
        user_id: int,
        shop_id: int,
        shop_update: ShopUpdate
) -> Shop:
    """Update a shop."""
    # Get the database model
    db_shop = get_shop(session, user_id, shop_id)

    if not db_shop:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shop not found"
        )

    # Check if update would create a duplicate name
    if shop_update.name:
        statement_existing = select(Shop).where(
            Shop.user_id == user_id,
            Shop.id != shop_id,
            Shop.name == shop_update.name
        )
        existing = session.exec(statement_existing).first()

        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Shop with this name already exists"
            )

    # Update fields
    update_data = shop_update.model_dump(exclude_unset=True)

    if "note" in update_data and update_data["note"] is None:
        update_data["note"] = ""

    for key, value in update_data.items():
        setattr(db_shop, key, value)

    session.add(db_shop)
    return db_shop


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

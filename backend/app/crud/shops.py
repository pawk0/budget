from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError
from ..models.shop import Shop
from ..schemas.page import NameSearchQuery
from ..schemas.shop import ShopCreate, ShopUpdate
from .common import apply_update, ensure_unique, get_owned, has_related, search_by_name

DUPLICATE_NAME = "Shop with this name already exists"


def get_shop(session: Session, user_id: int, shop_id: int) -> Shop:
    """Get a specific shop by ID for a user."""
    return get_owned(session, Shop, user_id, shop_id, "Shop not found")


def get_shops(session: Session, user_id: int, query: NameSearchQuery) -> Sequence[Shop]:
    """The user's shops that match `query`, by name."""
    return session.scalars(search_by_name(select(Shop).where(Shop.user_id == user_id), Shop.name, query)).all()


def create_shop(session: Session, user_id: int, shop: ShopCreate) -> Shop:
    """Create a new shop for a user."""
    ensure_unique(session, Shop, user_id, DUPLICATE_NAME, name=shop.name)

    db_shop = Shop(user_id=user_id, **shop.model_dump())
    session.add(db_shop)
    return db_shop


def update_shop(session: Session, user_id: int, shop_id: int, shop_update: ShopUpdate) -> Shop:
    """Update a shop."""
    db_shop = get_shop(session, user_id, shop_id)

    if shop_update.name is not None:
        ensure_unique(session, Shop, user_id, DUPLICATE_NAME, exclude_id=shop_id, name=shop_update.name)

    apply_update(db_shop, shop_update)
    return db_shop


def delete_shop(session: Session, user_id: int, shop_id: int) -> None:
    """Delete a shop.

    This will fail if the shop has any associated expenses.
    """
    db_shop = get_shop(session, user_id, shop_id)

    if has_related(session, Shop.expenses, db_shop.id):
        raise InvalidInputError("Cannot delete shop that has associated expenses")

    session.delete(db_shop)

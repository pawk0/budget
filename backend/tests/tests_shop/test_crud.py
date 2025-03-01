import pytest
from sqlmodel import Session
from backend.app.crud.shop import (
    get_shop, get_shops, create_shop,
    update_shop, delete_shop
)
from backend.app.models import Shop, User
from backend.app.schemas import ShopCreate, ShopUpdate
from fastapi import HTTPException


def test_create_shop(session: Session, test_user: User):
    shop_data = ShopCreate(name="New Shop")
    shop = create_shop(session, test_user.id, shop_data)
    assert shop.name == "New Shop"
    assert shop.user_id == test_user.id


def test_create_duplicate_shop(session: Session, test_user: User):
    shop_data = ShopCreate(name="Duplicate")
    create_shop(session, test_user.id, shop_data)

    with pytest.raises(HTTPException) as exc:
        create_shop(session, test_user.id, shop_data)
    assert exc.value.status_code == 400


def test_get_shop(session: Session, test_user: User):
    shop = Shop(name="Test Shop", user_id=test_user.id)
    session.add(shop)
    session.commit()

    result = get_shop(session, test_user.id, shop.id)
    assert result.name == "Test Shop"


def test_update_shop(session: Session, test_user: User):
    shop = Shop(name="Old Name", user_id=test_user.id)
    session.add(shop)
    session.commit()

    update_data = ShopUpdate(name="New Name")
    updated = update_shop(session, test_user.id, shop.id, update_data)
    assert updated.name == "New Name"


def test_delete_shop(session: Session, test_user: User):
    shop = Shop(name="To Delete", user_id=test_user.id)
    session.add(shop)
    session.commit()

    delete_shop(session, test_user.id, shop.id)
    shops = get_shops(session, test_user.id)
    assert len(shops) == 0
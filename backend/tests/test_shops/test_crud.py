import pytest
from sqlmodel import Session
from backend.app.crud.shop import (
    get_shop, get_shops, create_shop,
    update_shop, delete_shop
)
from backend.app.models import Shop, User
from backend.app.schemas import ShopCreate, ShopUpdate
from fastapi import HTTPException


def test_create_shop_user_id(session: Session, test_user: User):
    shop_data = ShopCreate(name="New Shop", note="Test note")
    shop = create_shop(session, test_user.id, shop_data)
    assert shop.name == "New Shop"
    assert shop.note == "Test note"
    assert shop.user_id == test_user.id


@pytest.mark.parametrize("name, note, expected", [
    ("Valid Shop", "Regular note", True),
    ("A" * 50, "B" * 1000, True),  # Max lengths
    ("Shorty", "", True),  # Empty note
    ("Not a Duplicate", None, True),  # No note
])
def test_create_shop_various_names(session: Session, test_user: User, name: str, note: str, expected: bool):
    shop_data_dict = {"name": name}
    if note is not None: shop_data_dict["note"] = note

    shop_data = ShopCreate(**shop_data_dict)

    if expected:
        shop = create_shop(session, test_user.id, shop_data)
        assert shop.name == name
        assert shop.note == (note if note else "")
    else:
        with pytest.raises(HTTPException) as exc:
            create_shop(session, test_user.id, shop_data)
        assert exc.value.status_code == 400


def test_create_duplicate_shop(session: Session, test_user: User):
    shop_data = ShopCreate(name="Duplicate", note="Original note")
    create_shop(session, test_user.id, shop_data)

    # Test duplicate with different note
    with pytest.raises(HTTPException) as exc:
        create_shop(session, test_user.id, ShopCreate(name="Duplicate", note="New note"))
    assert exc.value.status_code == 400
    assert "already exists" in str(exc.value.detail)


def test_get_shop(session: Session, test_user: User):
    shop = Shop(name="Test Shop", note="Test note", user_id=test_user.id)
    session.add(shop)
    session.commit()

    result = get_shop(session, test_user.id, shop.id)
    assert result.name == "Test Shop"
    assert result.note == "Test note"


@pytest.mark.parametrize("update_data, expected_note", [
    ({"name": "New Name"}, "Original note"),  # Name update only
    ({"note": "Updated note"}, "Updated note"),  # Note update only
    ({"name": "New Name", "note": None}, ""),  # Clear note
    ({"note": "B" * 1000}, "B" * 1000),  # Max length note
])
def test_update_shop(session: Session, test_user: User, update_data, expected_note):
    # Create initial shop
    shop = Shop(name="Old Name", note="Original note", user_id=test_user.id)
    session.add(shop)
    session.commit()

    # Perform update
    updated = update_shop(session, test_user.id, shop.id, ShopUpdate(**update_data))

    # Verify results
    assert updated.name == update_data.get("name", "Old Name")
    assert updated.note == expected_note


def test_delete_shop(session: Session, test_user: User):
    shop = Shop(name="To Delete", note="Delete me", user_id=test_user.id)
    session.add(shop)
    session.commit()

    delete_shop(session, test_user.id, shop.id)
    shops = get_shops(session, test_user.id)
    assert len(shops) == 0


def test_crud_operations_with_invalid_user(session: Session, test_user: User):
    # Create shop with valid user and note
    valid_shop = Shop(name="Valid", note="Test note", user_id=test_user.id)
    session.add(valid_shop)
    session.commit()

    # Test operations with invalid user ID
    with pytest.raises(HTTPException) as exc:
        get_shop(session, 9999, valid_shop.id)
    assert exc.value.status_code == 404
    assert "Shop not found" in str(exc.value.detail)

    # Verify note persists through failed updates
    original_note = valid_shop.note
    with pytest.raises(HTTPException) as exc:
        update_shop(session, 9999, valid_shop.id, ShopUpdate(note="Hacked"))
    assert exc.value.status_code == 404
    refreshed_shop = session.get(Shop, valid_shop.id)
    assert refreshed_shop.note == original_note

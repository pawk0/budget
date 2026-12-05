# tests/test_shop_schemas.py
import pytest
from pydantic import ValidationError

from backend.app.schemas import ShopCreate, ShopUpdate


# ShopCreate Tests
@pytest.mark.parametrize(
    "name, note, valid",
    [
        ("Walmart", "Grocery store", True),  # Valid normal case
        ("A" * 3, "", True),  # Minimum name length
        ("A" * 50, "B" * 1000, True),  # Maximum lengths
        ("Home Depot", None, True),  # Note optional
        ("AB", "Valid note", False),  # Name too short
        ("A" * 51, "Note", False),  # Name too long
        ("Valid", "C" * 1001, False),  # Note too long
        (None, "Valid note", False),  # Missing name
    ],
)
def test_shop_create_schema(name, note, valid):
    data = {"name": name}
    if note is not None:
        data["note"] = note

    if valid:
        obj = ShopCreate(**data)
        assert obj.note == (note if note else "")  # Test default
    else:
        with pytest.raises(ValidationError):
            ShopCreate(**data)


# ShopUpdate Tests
@pytest.mark.parametrize(
    "update_data, valid",
    [
        ({"name": "New Name"}, True),  # Valid name update
        ({"note": "Updated note"}, True),  # Valid note update
        ({"name": "A" * 50, "note": "B" * 1000}, True),  # Max lengths
        ({"name": "Sh"}, False),  # Name too short
        ({"name": "A" * 51}, False),  # Name too long
        ({"note": "C" * 1001}, False),  # Note too long
        ({}, True),  # Empty update allowed
        ({"name": None, "note": None}, False),  # Null values not allowed
    ],
)
def test_shop_update_schema(update_data, valid):
    if valid:
        ShopUpdate(**update_data)
    else:
        with pytest.raises(ValidationError):
            ShopUpdate(**update_data)

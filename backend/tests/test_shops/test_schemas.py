import pytest
from pydantic import ValidationError

from backend.app.schemas import ShopCreate, ShopUpdate


@pytest.mark.parametrize("name,valid", [
    ("ABC", True),  # Minimum length
    ("A" * 50, True),  # Maximum length
    ("Best Buy", True),  # Normal case
    ("Shop-2", True),  # Hyphen allowed
    ("Electronics_4U", True),  # Underscore allowed
    ("", False),  # Empty
    ("AB", False),  # Too short
    ("A" * 51, False),  # Too long
    # ("Invalid@Shop", False),  # Special characters
    (None, False),  # Missing required field
])
def test_shop_create_schema(name, valid):
    if valid:
        ShopCreate(name=name)
    else:
        with pytest.raises(ValidationError):
            ShopCreate(name=name)


@pytest.mark.parametrize("name,valid", [
    (None, True),  # Valid partial update
    ("New Name", True),  # Valid full update
    ("A", False),  # Too short
    ("A" * 51, False),  # Too long
])
def test_shop_update_schema(name, valid):
    if valid:
        ShopUpdate(name=name)
    else:
        with pytest.raises(ValidationError):
            ShopUpdate(name=name)

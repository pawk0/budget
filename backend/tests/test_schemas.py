from pydantic import ValidationError
import pytest
from backend.app.schemas import ShopCreate, ShopUpdate, ShopResponse

def test_shop_create_schema():
    valid_data = {"name": "Test Shop"}
    shop = ShopCreate(**valid_data)
    assert shop.name == "Test Shop"

    with pytest.raises(ValidationError):
        ShopCreate(name="A")  # Too short

def test_shop_update_schema():
    update = ShopUpdate(name="Updated Shop")
    assert update.name == "Updated Shop"

def test_shop_response_schema():
    data = {"id": 1, "user_id": 1, "name": "Test Shop"}
    response = ShopResponse(**data)
    assert response.model_dump() == data
import pytest
from pydantic import ValidationError
from datetime import datetime
from decimal import Decimal
from backend.app.schemas.user import UserCreate, UserResponse, UserUpdate


@pytest.mark.parametrize("login,password,valid", [
    ("john", "strongpass", True),  # Valid minimum
    ("a" * 20, "x" * 255, True),  # Valid maximum
    ("john@doe", "password", True),  # Special chars
    ("", "password", False),  # Empty login
    ("jo", "password", False),  # Too short login
    ("a" * 21, "password", False),  # Too long login
    ("john", "", False),  # Empty password
    ("john", "x" * 4, False),  # Too short password
    ("john", "x" * 256, False),  # Too long password
])
def test_user_create_schema(login, password, valid):
    if valid:
        UserCreate(login=login, password=password)
    else:
        with pytest.raises(ValidationError):
            UserCreate(login=login, password=password)


@pytest.mark.parametrize("login,password,base_id,valid", [
    ("newlogin", "newpass", 2, True),  # Full update
    (None, "newpass", None, True),  # Partial update
    ("a" * 21, "x", None, False),  # Invalid login
    ("valid", "x" * 256, None, False),  # Invalid password
])
def test_user_update_schema(login, password, base_id, valid):
    data = {}
    if login: data["login"] = login
    if password: data["password"] = password
    if base_id: data["base_currency_id"] = base_id

    if valid:
        UserUpdate(**data)
    else:
        with pytest.raises(ValidationError):
            UserUpdate(**data)


def test_user_response_schema():
    data = {
        "id": 1,
        "login": "testuser",
        "base_currency_id": 1,
        "created_at": datetime.now()
    }
    UserResponse(**data)

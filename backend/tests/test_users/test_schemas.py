# tests/test_user_schemas.py
import pytest
from pydantic import ValidationError
from backend.app.schemas.user import UserCreate, UserResponse, UserUpdate
from backend.app.utils import utcnow


@pytest.mark.parametrize("login,password,valid", [
    # Valid cases (check case conversion)
    ("John", "strongpass", True),
    ("JOHNDOE", "password", True),
    ("John_Doe123", "password", True),
    ("a" * 50, "x" * 255, True),

    # Invalid cases
    ("john@doe", "password", False),
    ("_login", "password", False),
    ("", "password", False),
    ("jo", "password", False),
    ("a" * 51, "password", False),
    ("john", "", False),
])
def test_user_create_schema(login, password, valid):
    if valid:
        user = UserCreate(login=login, password=password)
        # Verify lowercase conversion
        assert user.login == login.lower(), "Login should be converted to lowercase"
    else:
        with pytest.raises(ValidationError):
            UserCreate(login=login, password=password)


@pytest.mark.parametrize("login,password,base_id,valid", [
    # Case conversion tests
    ("NewLogin", "newpass", 2, True),
    ("UPPERCASE", None, None, True),
    (None, "NewPassword123!", None, True),

    # Edge cases
    ("a" * 51, "x", None, False),
    ("invalid!", "password", None, False),
])
def test_user_update_schema(login, password, base_id, valid):
    data = {}
    if login: data["login"] = login
    if password: data["password"] = password
    if base_id: data["base_currency_id"] = base_id

    if valid:
        user_update = UserUpdate(**data)
        if login:
            assert user_update.login == login.lower(), "Login should be lowercase"
    else:
        with pytest.raises(ValidationError):
            UserUpdate(**data)


def test_user_response_schema():
    # Test case conversion in response model
    data = {
        "id": 1,
        "login": "TestUser123",  # Intentionally mixed case
        "base_currency_id": 1,
        "created_at": utcnow()
    }
    response = UserResponse(**data)
    assert response.login == "testuser123", "Response login should be lowercase"

import pytest
from fastapi import HTTPException

from backend.app.dependencies import get_valid_user_id
from backend.app.models import User


def test_get_valid_user_id_success():
    user = User(id=1, login="testuser", password_hash="hash")
    user_id = get_valid_user_id(current_user=user)
    assert user_id == 1


def test_get_valid_user_id_missing_id():
    user = User(id=None, login="testuser", password_hash="hash")
    with pytest.raises(HTTPException) as exc:
        get_valid_user_id(current_user=user)
    assert exc.value.status_code == 400
    assert exc.value.detail == "User id must be set."

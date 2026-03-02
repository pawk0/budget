import pytest
from sqlmodel import Session
from fastapi import HTTPException
from backend.app.crud.auth import authenticate_user
from backend.app.models import User
from backend.app.security import get_password_hash

def test_authenticate_user_success(session: Session, test_user: User):
    # test_user is already in DB with TEST_USER_PASSWORD
    from backend.tests.conftest import TEST_USER_LOGIN, TEST_USER_PASSWORD
    result = authenticate_user(session, TEST_USER_LOGIN, TEST_USER_PASSWORD)
    assert "access_token" in result
    assert result["token_type"] == "bearer"

def test_authenticate_user_invalid_password(session: Session, test_user: User):
    from backend.tests.conftest import TEST_USER_LOGIN
    with pytest.raises(HTTPException) as exc:
        authenticate_user(session, TEST_USER_LOGIN, "wrongpass")
    assert exc.value.status_code == 401

def test_authenticate_user_not_found(session: Session):
    with pytest.raises(HTTPException) as exc:
        authenticate_user(session, "nonexistent", "pass")
    assert exc.value.status_code == 401

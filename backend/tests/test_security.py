from datetime import timedelta

import pytest
from fastapi import HTTPException
from jose import jwt
from sqlalchemy.orm import Session

from backend.app.config import ALGORITHM, SECRET_KEY
from backend.app.models import User
from backend.app.security import create_access_token, get_current_user, get_password_hash, verify_password


def test_password_hashing():
    password = "secretpassword"
    hashed = get_password_hash(password)
    assert hashed != password
    assert verify_password(password, hashed) is True
    assert verify_password("wrongpassword", hashed) is False


def test_verify_password_errors():
    # Test with invalid hash types
    assert verify_password("pass", None) is False
    assert verify_password("pass", 123) is False


def test_create_access_token():
    data = {"sub": "testuser"}
    token = create_access_token(data)
    decoded = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    assert decoded["sub"] == "testuser"
    assert "exp" in decoded


def test_create_access_token_with_delta():
    data = {"sub": "testuser"}
    delta = timedelta(minutes=10)
    token = create_access_token(data, expires_delta=delta)
    decoded = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    assert decoded["sub"] == "testuser"


def test_get_current_user_valid(session: Session, test_user: User):
    token = create_access_token({"sub": test_user.login})
    user = get_current_user(token, session)
    assert user.id == test_user.id


def test_get_current_user_invalid_token(session: Session):
    with pytest.raises(HTTPException) as exc:
        get_current_user("invalidtoken", session)
    assert exc.value.status_code == 401


def test_get_current_user_missing_sub(session: Session):
    token = create_access_token({"not_sub": "user"})
    with pytest.raises(HTTPException) as exc:
        get_current_user(token, session)
    assert exc.value.status_code == 401


def test_get_current_user_not_found(session: Session):
    token = create_access_token({"sub": "nonexistent"})
    with pytest.raises(HTTPException) as exc:
        get_current_user(token, session)
    assert exc.value.status_code == 401

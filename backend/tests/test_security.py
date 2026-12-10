from datetime import timedelta
from typing import Any

import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.config import ALGORITHM, SECRET_KEY
from backend.app.models.user import User
from backend.app.security import create_access_token, get_current_user, get_password_hash, verify_password
from backend.app.utils import utcnow


def test_password_hashing():
    password = "secretpassword"
    hashed = get_password_hash(password)
    assert hashed != password
    assert verify_password(password, hashed) is True
    assert verify_password("wrongpassword", hashed) is False


def test_verify_password_errors():
    # Invalid hash types, deliberately outside the annotated `str`
    assert verify_password("pass", None) is False  # pyrefly: ignore[bad-argument-type]
    assert verify_password("pass", 123) is False  # pyrefly: ignore[bad-argument-type]


def test_create_access_token():
    token = create_access_token(42)
    decoded = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    assert decoded["sub"] == "42"
    assert "exp" in decoded


def test_create_access_token_with_delta():
    token = create_access_token(42, expires_delta=timedelta(minutes=10))
    decoded = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    assert decoded["sub"] == "42"
    assert decoded["exp"] - utcnow().timestamp() == pytest.approx(600, abs=5)


def test_get_current_user_valid(session: Session, test_user: User):
    token = create_access_token(test_user.id)
    user = get_current_user(token, session)
    assert user.id == test_user.id


def test_get_current_user_invalid_token(session: Session):
    with pytest.raises(HTTPException) as exc:
        get_current_user("invalidtoken", session)
    assert exc.value.status_code == 401


@pytest.mark.parametrize(
    "claims",
    [
        {"not_sub": "1"},  # missing subject
        {"sub": "testuser"},  # login-based subject from older tokens
    ],
)
@pytest.mark.usefixtures("test_user")  # A user with login "testuser" exists
def test_get_current_user_rejects_bad_subject(session: Session, claims: dict[str, Any]):
    token = jwt.encode({**claims, "exp": utcnow() + timedelta(minutes=5)}, SECRET_KEY, algorithm=ALGORITHM)
    with pytest.raises(HTTPException) as exc:
        get_current_user(token, session)
    assert exc.value.status_code == 401


def test_get_current_user_not_found(session: Session):
    token = create_access_token(9999)
    with pytest.raises(HTTPException) as exc:
        get_current_user(token, session)
    assert exc.value.status_code == 401


def test_token_survives_rename_and_is_not_inherited(client: TestClient, test_user: User):
    """A renamed user keeps their identity; whoever registers the old login does not get it."""
    old_login = test_user.login
    assert client.patch("/api/users/me", json={"login": "renamed"}).status_code == 200
    assert client.post("/api/users", json={"login": old_login, "password": "password"}).status_code == 201

    me = client.get("/api/users/me")
    assert me.status_code == 200
    assert me.json()["id"] == test_user.id
    assert me.json()["login"] == "renamed"

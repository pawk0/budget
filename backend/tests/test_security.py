import hashlib
from datetime import timedelta
from typing import Any

import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.config import ACCESS_TOKEN_EXPIRE_MINUTES, ALGORITHM, SECRET_KEY
from backend.app.crud.auth import create_login_session
from backend.app.models.login_session import LoginSession
from backend.app.models.user import User
from backend.app.security import (
    create_access_token,
    get_current_login_session,
    get_current_user,
    get_password_hash,
    hash_refresh_token,
    new_refresh_token,
    verify_password,
)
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


def login_session_for(session: Session, user: User) -> LoginSession:
    login_session, _ = create_login_session(session, user)
    session.commit()
    return login_session


def test_create_access_token():
    token = create_access_token(42, 7)
    decoded = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    assert decoded["sub"] == "42"
    assert decoded["sid"] == 7
    assert decoded["exp"] - utcnow().timestamp() == pytest.approx(ACCESS_TOKEN_EXPIRE_MINUTES * 60, abs=5)


def test_create_access_token_with_delta():
    token = create_access_token(42, 7, expires_delta=timedelta(minutes=10))
    decoded = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    assert decoded["sub"] == "42"
    assert decoded["exp"] - utcnow().timestamp() == pytest.approx(600, abs=5)


def test_refresh_token_is_random_and_stored_hashed():
    token = new_refresh_token()
    assert len(token) >= 43  # 32 random bytes
    assert token != new_refresh_token()
    assert hash_refresh_token(token) == hashlib.sha256(token.encode()).hexdigest()


def test_get_current_login_session_valid(session: Session, test_user: User):
    login_session = login_session_for(session, test_user)
    token = create_access_token(test_user.id, login_session.id)
    assert get_current_login_session(token, session) is login_session
    assert get_current_user(login_session) is test_user


def test_get_current_login_session_invalid_token(session: Session):
    with pytest.raises(HTTPException) as exc:
        get_current_login_session("invalidtoken", session)
    assert exc.value.status_code == 401


def test_get_current_login_session_rejects_expired_token(session: Session, test_user: User):
    login_session = login_session_for(session, test_user)
    token = create_access_token(test_user.id, login_session.id, expires_delta=timedelta(seconds=-1))
    with pytest.raises(HTTPException) as exc:
        get_current_login_session(token, session)
    assert exc.value.status_code == 401


@pytest.mark.parametrize(
    "claims",
    [
        {"sid": 1},  # missing subject
        {"sub": "1"},  # missing session
        {"sub": "testuser", "sid": 1},  # login-based subject
        {"sub": "1", "sid": "first"},  # not a session id
    ],
)
def test_get_current_login_session_rejects_bad_claims(session: Session, test_user: User, claims: dict[str, Any]):
    # Claims name user 1, login "testuser", and session 1: they exist, so only the claims' shape is at fault.
    assert (test_user.id, test_user.login, login_session_for(session, test_user).id) == (1, "testuser", 1)
    token = jwt.encode({**claims, "exp": utcnow() + timedelta(minutes=5)}, SECRET_KEY, algorithm=ALGORITHM)
    with pytest.raises(HTTPException) as exc:
        get_current_login_session(token, session)
    assert exc.value.status_code == 401


def test_get_current_login_session_needs_the_session_of_the_subject(
    session: Session, test_user: User, other_user: User
):
    theirs = login_session_for(session, other_user)
    for user_id, login_session_id in [(test_user.id, theirs.id), (test_user.id, 9999), (9999, theirs.id)]:
        token = create_access_token(user_id, login_session_id)
        with pytest.raises(HTTPException) as exc:
            get_current_login_session(token, session)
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

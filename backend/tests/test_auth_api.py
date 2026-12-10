"""Signing in, refreshing the access token and logging out (`/api/auth`)."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import ACCESS_TOKEN_EXPIRE_MINUTES, REFRESH_TOKEN_EXPIRE_DAYS
from backend.app.crud.auth import create_login_session
from backend.app.models.login_session import LoginSession
from backend.app.models.user import User
from backend.app.routers.api import auth as auth_router
from backend.app.security import REFRESH_COOKIE_NAME
from backend.app.utils import utcnow
from backend.tests.conftest import TEST_USER_LOGIN, TEST_USER_PASSWORD, sign_in


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def login(client: TestClient) -> Response:
    return client.post("/api/auth/login", data={"username": TEST_USER_LOGIN, "password": TEST_USER_PASSWORD})


def sessions_of(session: Session, user: User) -> list[LoginSession]:
    session.expire_all()
    return list(session.scalars(select(LoginSession).where(LoginSession.user_id == user.id)))


def latest_session(session: Session, user: User) -> LoginSession:
    return max(sessions_of(session, user), key=lambda s: s.id)


def test_login_returns_token_that_authenticates(client: TestClient, test_user: User):
    client.headers.pop("Authorization")

    response = login(client)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == ACCESS_TOKEN_EXPIRE_MINUTES * 60

    me = client.get("/api/users/me", headers=bearer(body["access_token"]))
    assert me.status_code == 200
    assert me.json()["id"] == test_user.id


def test_login_sets_refresh_token_as_httponly_cookie_for_auth_endpoints_only(client: TestClient):
    response = login(client)

    cookie = response.headers["set-cookie"]
    assert cookie.startswith(f"{REFRESH_COOKIE_NAME}=")
    assert "HttpOnly" in cookie
    assert "Path=/api/auth" in cookie
    assert "SameSite=strict" in cookie
    assert f"Max-Age={REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60}" in cookie
    assert "Secure" not in cookie  # development runs on plain http


def test_refresh_cookie_is_secure_where_configured(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(auth_router, "REFRESH_COOKIE_SECURE", True)
    assert "Secure" in login(client).headers["set-cookie"]


@pytest.mark.parametrize(("username", "password"), [(TEST_USER_LOGIN, "wrong"), ("nobody", TEST_USER_PASSWORD)])
def test_login_with_wrong_credentials_is_rejected(client: TestClient, username: str, password: str):
    response = client.post("/api/auth/login", data={"username": username, "password": password})

    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert "set-cookie" not in response.headers


def test_login_clears_away_expired_sessions(client: TestClient, session: Session, test_user: User):
    expired, _ = create_login_session(session, test_user)
    expired.expires_at = utcnow() - timedelta(seconds=1)
    session.commit()

    assert login(client).status_code == 200

    remaining = sessions_of(session, test_user)
    assert len(remaining) == 2  # the client fixture's session and the new one
    assert all(s.expires_at > utcnow() for s in remaining)


def test_request_with_tampered_token_is_rejected(client: TestClient):
    token = client.headers["Authorization"].removeprefix("Bearer ")
    tampered = token[:-2] + ("AA" if not token.endswith("AA") else "BB")

    response = client.get("/api/users/me", headers=bearer(tampered))

    assert response.status_code == 401


def test_refresh_returns_new_access_token_and_extends_session(client: TestClient, session: Session, test_user: User):
    browser = sign_in()
    login_session = latest_session(session, test_user)
    login_session.expires_at = utcnow() + timedelta(days=1)
    session.commit()

    response = browser.post("/api/auth/refresh")

    assert response.status_code == 200
    body = response.json()
    assert body["expires_in"] == ACCESS_TOKEN_EXPIRE_MINUTES * 60
    assert client.get("/api/users/me", headers=bearer(body["access_token"])).json()["id"] == test_user.id
    # The session, and the cookie, last another full lifetime from now; the token stays the same.
    assert f"Max-Age={REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60}" in response.headers["set-cookie"]
    session.refresh(login_session)
    expected = utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    assert abs(login_session.expires_at - expected) < timedelta(minutes=1)
    assert browser.post("/api/auth/refresh").status_code == 200


def test_refresh_needs_the_cookie(client: TestClient):
    assert client.post("/api/auth/refresh").status_code == 401

    client.cookies.set(REFRESH_COOKIE_NAME, "not-a-refresh-token")
    assert client.post("/api/auth/refresh").status_code == 401


@pytest.mark.usefixtures("client")  # points the app at the test database
def test_expired_session_neither_refreshes_nor_authenticates(session: Session, test_user: User):
    browser = sign_in()
    for login_session in sessions_of(session, test_user):
        login_session.expires_at = utcnow() - timedelta(seconds=1)
    session.commit()

    assert browser.post("/api/auth/refresh").status_code == 401
    assert browser.get("/api/users/me").status_code == 401


def test_logout_ends_the_session_and_its_access_tokens(client: TestClient, session: Session, test_user: User):
    browser = sign_in()
    browser_session_id = latest_session(session, test_user).id
    refreshed = browser.post("/api/auth/refresh").json()["access_token"]

    response = browser.post("/api/auth/logout")

    assert response.status_code == 204
    assert f'{REFRESH_COOKIE_NAME}=""' in response.headers["set-cookie"]
    assert "Max-Age=0" in response.headers["set-cookie"]
    assert REFRESH_COOKIE_NAME not in browser.cookies
    assert browser.get("/api/users/me").status_code == 401
    assert browser.get("/api/users/me", headers=bearer(refreshed)).status_code == 401
    assert browser.post("/api/auth/refresh").status_code == 401
    # Only that session: the client fixture's is still signed in.
    remaining = [s.id for s in sessions_of(session, test_user)]
    assert remaining
    assert browser_session_id not in remaining
    assert client.get("/api/users/me").status_code == 200


def test_logout_when_signed_out_succeeds(client: TestClient):
    assert client.post("/api/auth/logout").status_code == 204

    client.cookies.set(REFRESH_COOKIE_NAME, "not-a-refresh-token")
    assert client.post("/api/auth/logout").status_code == 204

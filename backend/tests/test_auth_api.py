import pytest
from fastapi.testclient import TestClient

from backend.app.models.user import User
from backend.tests.conftest import TEST_USER_LOGIN, TEST_USER_PASSWORD


def test_login_returns_token_that_authenticates(client: TestClient, test_user: User):
    client.headers.pop("Authorization")

    response = client.post("/api/token", data={"username": TEST_USER_LOGIN, "password": TEST_USER_PASSWORD})

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"

    me = client.get("/api/users/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200
    assert me.json()["id"] == test_user.id


@pytest.mark.parametrize(("username", "password"), [(TEST_USER_LOGIN, "wrong"), ("nobody", TEST_USER_PASSWORD)])
def test_login_with_wrong_credentials_is_rejected(client: TestClient, test_user: User, username: str, password: str):
    response = client.post("/api/token", data={"username": username, "password": password})

    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_request_with_tampered_token_is_rejected(client: TestClient, test_user: User):
    token = client.headers["Authorization"].removeprefix("Bearer ")
    tampered = token[:-2] + ("AA" if not token.endswith("AA") else "BB")

    response = client.get("/api/users/me", headers={"Authorization": f"Bearer {tampered}"})

    assert response.status_code == 401

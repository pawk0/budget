"""CORS on the real app. How the allowed origins are read from the environment is in test_config.py."""

import pytest
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from backend.app import config
from backend.app.main import app


def allowed_origins() -> list[str]:
    """The origins the app was built with: `main` took them from `config` when it was imported."""
    origins = next(m.kwargs["allow_origins"] for m in app.user_middleware if m.cls is CORSMiddleware)
    assert isinstance(origins, list)
    return origins


ALLOWED_ORIGINS = allowed_origins()


@pytest.fixture
def client():
    # Not entered as a context manager: that would run the app's startup, which creates the production database.
    return TestClient(app)


def preflight(client: TestClient, origin: str):
    return client.options("/api/health", headers={"Origin": origin, "Access-Control-Request-Method": "GET"})


def test_origins_come_from_config():
    assert ALLOWED_ORIGINS
    assert ALLOWED_ORIGINS == config.BACKEND_CORS_ORIGINS


@pytest.mark.parametrize("origin", ALLOWED_ORIGINS)
def test_allowed_origin(client: TestClient, origin: str):
    response = preflight(client, origin)
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin
    assert response.headers["access-control-allow-credentials"] == "true"

    response = client.get("/api/health", headers={"Origin": origin})
    assert response.headers["access-control-allow-origin"] == origin


def test_other_origin_is_refused(client: TestClient):
    response = preflight(client, "https://evil.example.com")
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers

    response = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert "access-control-allow-origin" not in response.headers

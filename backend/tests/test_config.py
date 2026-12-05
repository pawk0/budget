import importlib
import logging
import os

import pytest

from backend.app import config


@pytest.fixture(autouse=True)
def clean_env():
    # Save original env
    original_env = os.environ.get("ENV")
    original_secret_key = os.environ.get("SECRET_KEY")

    yield

    # Restore original env
    if original_env:
        os.environ["ENV"] = original_env
    elif "ENV" in os.environ:
        del os.environ["ENV"]

    if original_secret_key:
        os.environ["SECRET_KEY"] = original_secret_key
    elif "SECRET_KEY" in os.environ:
        del os.environ["SECRET_KEY"]


def test_secret_key_dev_default_warning(caplog):
    os.environ["ENV"] = "development"
    if "SECRET_KEY" in os.environ:
        del os.environ["SECRET_KEY"]

    with caplog.at_level(logging.WARNING):
        importlib.reload(config)

    assert config.SECRET_KEY == config.DEV_SECRET_KEY_PLACEHOLDER
    assert "SECRET_KEY is using the default placeholder" in caplog.text


def test_secret_key_dev_custom():
    os.environ["ENV"] = "development"
    os.environ["SECRET_KEY"] = "dev-secret-key"

    importlib.reload(config)
    assert config.SECRET_KEY == "dev-secret-key"


def test_secret_key_prod_default_raises():
    os.environ["ENV"] = "production"
    if "SECRET_KEY" in os.environ:
        del os.environ["SECRET_KEY"]

    with pytest.raises(ValueError) as exc:
        importlib.reload(config)
    assert "SECRET_KEY must be set via environment variable in production" in str(exc.value)


def test_secret_key_prod_empty_raises():
    os.environ["ENV"] = "production"
    os.environ["SECRET_KEY"] = ""

    with pytest.raises(ValueError) as exc:
        importlib.reload(config)
    assert "SECRET_KEY must be set via environment variable in production" in str(exc.value)


def test_secret_key_prod_custom_works():
    os.environ["ENV"] = "production"
    os.environ["SECRET_KEY"] = "super-secret-prod-key-0123456789abcdef"
    os.environ["BACKEND_CORS_ORIGINS"] = "http://localhost:3000"

    importlib.reload(config)
    assert config.SECRET_KEY == "super-secret-prod-key-0123456789abcdef"


def test_secret_key_prod_too_short_raises():
    os.environ["ENV"] = "production"
    os.environ["SECRET_KEY"] = "short-prod-key"
    os.environ["BACKEND_CORS_ORIGINS"] = "http://localhost:3000"

    with pytest.raises(ValueError) as exc:
        importlib.reload(config)
    assert "at least 32 bytes" in str(exc.value)


def test_cors_origins_dev_default(caplog):
    os.environ["ENV"] = "development"
    if "BACKEND_CORS_ORIGINS" in os.environ:
        del os.environ["BACKEND_CORS_ORIGINS"]

    with caplog.at_level(logging.INFO):
        importlib.reload(config)

    assert config.BACKEND_CORS_ORIGINS == ["http://localhost:3000", "http://localhost:5173"]
    assert "allowing common localhost origins in development mode" in caplog.text


def test_cors_origins_dev_custom():
    os.environ["ENV"] = "development"
    os.environ["BACKEND_CORS_ORIGINS"] = "http://localhost:8000"

    importlib.reload(config)
    assert config.BACKEND_CORS_ORIGINS == ["http://localhost:8000"]


def test_database_and_default_currency_from_env(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./other.db")
    monkeypatch.setenv("DEFAULT_CURRENCY_NAME", "Euro")
    monkeypatch.setenv("DEFAULT_CURRENCY_ISO_CODE", "EUR")
    try:
        importlib.reload(config)
        assert config.DATABASE_URL == "sqlite:///./other.db"
        assert config.DEFAULT_CURRENCY_NAME == "Euro"
        assert config.DEFAULT_CURRENCY_ISO_CODE == "EUR"
    finally:
        monkeypatch.undo()
        importlib.reload(config)

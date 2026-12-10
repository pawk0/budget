"""Settings that `backend.app.config` reads from the environment.

`config` reads the environment when it is imported, so each test sets the variables it needs and reloads the module.
The autouse `environment` fixture starts every test with none of those variables set, and afterwards restores the
environment and reloads `config` again, so no later test sees a setting changed here.
"""

import importlib
import logging
from collections.abc import Callable
from types import ModuleType

import pytest

from backend.app import config

CONFIG_VARIABLES = (
    "ENV",
    "DATABASE_URL",
    "DEFAULT_CURRENCY_NAME",
    "DEFAULT_CURRENCY_ISO_CODE",
    "SECRET_KEY",
    "ALGORITHM",
    "ACCESS_TOKEN_EXPIRE_MINUTES",
    "REFRESH_TOKEN_EXPIRE_DAYS",
    "BACKEND_CORS_ORIGINS",
)
# The `load` fixture: sets environment variables, then reloads `config`.
Load = Callable[..., ModuleType]

PROD_SECRET_KEY = "super-secret-prod-key-0123456789abcdef"
PROD_ORIGINS = "https://app.example.com"


@pytest.fixture(autouse=True)
def environment(monkeypatch: pytest.MonkeyPatch):
    for name in CONFIG_VARIABLES:
        monkeypatch.delenv(name, raising=False)
    yield
    monkeypatch.undo()
    importlib.reload(config)


@pytest.fixture
def load(monkeypatch: pytest.MonkeyPatch) -> Load:
    """Set the given environment variables, then reload `config` and return it."""

    def load(**variables: str) -> ModuleType:
        for name, value in variables.items():
            monkeypatch.setenv(name, value)
        return importlib.reload(config)

    return load


def test_development_defaults(load: Load, caplog: pytest.LogCaptureFixture):
    with caplog.at_level(logging.INFO):
        settings = load()

    assert settings.ENV == "development"
    assert settings.DATABASE_URL == "sqlite:///./budget.db"
    assert settings.SECRET_KEY == settings.DEV_SECRET_KEY_PLACEHOLDER
    assert "SECRET_KEY is using the default placeholder" in caplog.text
    assert settings.BACKEND_CORS_ORIGINS == ["http://localhost:3000", "http://localhost:5173"]
    assert "allowing common localhost origins in development mode" in caplog.text
    assert (settings.ACCESS_TOKEN_EXPIRE_MINUTES, settings.REFRESH_TOKEN_EXPIRE_DAYS) == (15, 30)
    assert settings.REFRESH_COOKIE_SECURE is False


def test_database_and_default_currency_from_env(load: Load):
    settings = load(DATABASE_URL="sqlite:///./other.db", DEFAULT_CURRENCY_NAME="Euro", DEFAULT_CURRENCY_ISO_CODE="EUR")
    assert settings.DATABASE_URL == "sqlite:///./other.db"
    assert settings.DEFAULT_CURRENCY_NAME == "Euro"
    assert settings.DEFAULT_CURRENCY_ISO_CODE == "EUR"


def test_secret_key_dev_custom(load: Load):
    assert load(SECRET_KEY="dev-secret-key").SECRET_KEY == "dev-secret-key"


def test_secret_key_prod_custom(load: Load):
    settings = load(ENV="Production", SECRET_KEY=PROD_SECRET_KEY, BACKEND_CORS_ORIGINS=PROD_ORIGINS)
    assert settings.ENV == "production"
    assert settings.SECRET_KEY == PROD_SECRET_KEY
    assert settings.REFRESH_COOKIE_SECURE is True


def test_token_lifetimes_from_env(load: Load):
    settings = load(ACCESS_TOKEN_EXPIRE_MINUTES="5", REFRESH_TOKEN_EXPIRE_DAYS="7")
    assert (settings.ACCESS_TOKEN_EXPIRE_MINUTES, settings.REFRESH_TOKEN_EXPIRE_DAYS) == (5, 7)


@pytest.mark.parametrize("secret_key", [None, "", config.DEV_SECRET_KEY_PLACEHOLDER])
def test_secret_key_prod_must_be_set(load: Load, secret_key: str | None):
    variables = {"ENV": "production", "BACKEND_CORS_ORIGINS": PROD_ORIGINS}
    if secret_key is not None:
        variables["SECRET_KEY"] = secret_key
    with pytest.raises(ValueError, match="SECRET_KEY must be set via environment variable in production"):
        load(**variables)


def test_secret_key_prod_too_short(load: Load):
    with pytest.raises(ValueError, match="at least 32 bytes"):
        load(ENV="production", SECRET_KEY="short-prod-key", BACKEND_CORS_ORIGINS=PROD_ORIGINS)


def test_cors_origins_parsed(load: Load):
    settings = load(BACKEND_CORS_ORIGINS=" http://localhost:8000 , ,https://app.example.com,")
    assert settings.BACKEND_CORS_ORIGINS == ["http://localhost:8000", "https://app.example.com"]


@pytest.mark.parametrize(
    ("origins", "message"),
    [
        (None, "BACKEND_CORS_ORIGINS must be explicitly set in production"),
        (" , ", "BACKEND_CORS_ORIGINS must be explicitly set in production"),
        ("https://app.example.com,*", "Wildcard origin '\\*' is not allowed in production"),
    ],
)
def test_cors_origins_prod_must_be_listed(load: Load, origins: str | None, message: str):
    variables = {"ENV": "production", "SECRET_KEY": PROD_SECRET_KEY}
    if origins is not None:
        variables["BACKEND_CORS_ORIGINS"] = origins
    with pytest.raises(ValueError, match=message):
        load(**variables)

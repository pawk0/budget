import os
import importlib
import logging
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

    assert config.SECRET_KEY == "your-secret-key-here"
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
    os.environ["SECRET_KEY"] = "super-secret-prod-key"
    os.environ["BACKEND_CORS_ORIGINS"] = "http://localhost:3000"

    importlib.reload(config)
    assert config.SECRET_KEY == "super-secret-prod-key"

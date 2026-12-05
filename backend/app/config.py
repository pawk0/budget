import logging
import os

# General configuration
ENV = os.getenv("ENV", "development").lower()

# Database configuration. A relative SQLite path resolves against the working directory.
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./budget.db")

# Currency every new user starts with, used as their base currency.
DEFAULT_CURRENCY_NAME = os.getenv("DEFAULT_CURRENCY_NAME", "Polski Złoty")
DEFAULT_CURRENCY_ISO_CODE = os.getenv("DEFAULT_CURRENCY_ISO_CODE", "PLN")

# Security configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-here")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

# ────────────────────────────────────────────────
# SECRET_KEY handling
# ────────────────────────────────────────────────
if ENV == "production":
    if not SECRET_KEY or SECRET_KEY == "your-secret-key-here":
        raise ValueError(
            "SECRET_KEY must be set via environment variable in production. "
            "It cannot be empty or the default placeholder value."
        )
elif SECRET_KEY == "your-secret-key-here":
    logging.warning(
        "SECRET_KEY is using the default placeholder value. "
        "This is acceptable only for local development. "
        "Set a secure, unique SECRET_KEY in your environment for any real usage."
    )

# ────────────────────────────────────────────────
# CORS configuration
# ────────────────────────────────────────────────
_cors_origins_raw = os.getenv("BACKEND_CORS_ORIGINS", "").strip()

if _cors_origins_raw:
    BACKEND_CORS_ORIGINS = [origin.strip() for origin in _cors_origins_raw.split(",") if origin.strip()]
else:
    BACKEND_CORS_ORIGINS = []

if ENV == "production":
    if not BACKEND_CORS_ORIGINS:
        raise ValueError(
            "BACKEND_CORS_ORIGINS must be explicitly set in production. "
            "Example: BACKEND_CORS_ORIGINS=https://app.example.com,https://www.example.com"
        )
    if "*" in BACKEND_CORS_ORIGINS:
        raise ValueError(
            "Wildcard origin '*' is not allowed in production for security reasons. "
            "List specific allowed origins instead."
        )
elif not BACKEND_CORS_ORIGINS:
    # Development mode: restricted localhost defaults
    BACKEND_CORS_ORIGINS = ["http://localhost:3000", "http://localhost:5173"]
    logging.info(
        "BACKEND_CORS_ORIGINS was not set → allowing common localhost origins in development mode. "
        "This is convenient for local frontends (e.g. Vite, Next.js, etc.) running on different ports."
    )

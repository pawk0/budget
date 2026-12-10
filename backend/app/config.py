import logging
import os

logger = logging.getLogger(__name__)

# General configuration
ENV = os.getenv("ENV", "development").lower()

# Database configuration. A relative SQLite path resolves against the working directory.
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./budget.db")

# Currency every new user starts with, used as their base currency.
DEFAULT_CURRENCY_NAME = os.getenv("DEFAULT_CURRENCY_NAME", "Polski Złoty")
DEFAULT_CURRENCY_ISO_CODE = os.getenv("DEFAULT_CURRENCY_ISO_CODE", "PLN")

# Security configuration
# Placeholder for local development only; refused in production. HS256 wants a key of at least 32 bytes.
DEV_SECRET_KEY_PLACEHOLDER = "insecure-development-secret-key-do-not-use"  # noqa: S105
MIN_SECRET_KEY_BYTES = 32
SECRET_KEY = os.getenv("SECRET_KEY", DEV_SECRET_KEY_PLACEHOLDER)
ALGORITHM = os.getenv("ALGORITHM", "HS256")
# A signed-in client holds a short-lived access token, sent as `Authorization: Bearer`, and a refresh token in an
# httpOnly cookie, which gets it a new access token. The refresh token stops working this many days after it was last
# used, or at once on logout or a password change.
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "15"))
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "30"))
# Browsers send a Secure cookie over HTTPS only, and local development runs on plain http.
REFRESH_COOKIE_SECURE = ENV == "production"

# ────────────────────────────────────────────────
# SECRET_KEY handling
# ────────────────────────────────────────────────
if ENV == "production":
    if not SECRET_KEY or SECRET_KEY == DEV_SECRET_KEY_PLACEHOLDER:
        raise ValueError(
            "SECRET_KEY must be set via environment variable in production. "
            "It cannot be empty or the default placeholder value."
        )
    if len(SECRET_KEY.encode()) < MIN_SECRET_KEY_BYTES:
        raise ValueError(
            f"SECRET_KEY must be at least {MIN_SECRET_KEY_BYTES} bytes long in production. "
            'Generate one with: python -c "import secrets; print(secrets.token_urlsafe(48))"'
        )
elif SECRET_KEY == DEV_SECRET_KEY_PLACEHOLDER:
    logger.warning(
        "SECRET_KEY is using the default placeholder value. "
        "This is acceptable only for local development. "
        "Set a secure, unique SECRET_KEY in your environment for any real usage."
    )

# ────────────────────────────────────────────────
# CORS configuration
# ────────────────────────────────────────────────
_cors_origins_raw = os.getenv("BACKEND_CORS_ORIGINS", "").strip()

BACKEND_CORS_ORIGINS: list[str] = [origin.strip() for origin in _cors_origins_raw.split(",") if origin.strip()]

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
    logger.info(
        "BACKEND_CORS_ORIGINS was not set → allowing common localhost origins in development mode. "
        "This is convenient for local frontends (e.g. Vite, Next.js, etc.) running on different ports."
    )

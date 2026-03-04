import os
import logging

# Security configuration
# TODO: In production, ensure SECRET_KEY is set via environment variable
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-here")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

# CORS configuration
# BACKEND_CORS_ORIGINS is a comma-separated list of origins
# e.g: "http://localhost,http://localhost:4200,http://localhost:3000"
_cors_origins = os.getenv("BACKEND_CORS_ORIGINS", "")
BACKEND_CORS_ORIGINS = [origin.strip() for origin in _cors_origins.split(",") if origin.strip()]

if SECRET_KEY == "your-secret-key-here":
    logging.warning(
        "SECRET_KEY is using the default value. "
        "For security, please set a unique SECRET_KEY in your environment variables."
    )

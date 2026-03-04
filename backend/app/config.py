import os
import logging

# General configuration
ENV = os.getenv("ENV", "development")

# Security configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-here")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

if ENV == "production":
    if SECRET_KEY == "your-secret-key-here" or not SECRET_KEY:
        raise ValueError(
            "SECRET_KEY must be set via environment variable in production. "
            "It cannot be the default or empty."
        )
elif SECRET_KEY == "your-secret-key-here":
    logging.warning(
        "SECRET_KEY is using the default value. "
        "For security, please set a unique SECRET_KEY in your environment variables."
    )

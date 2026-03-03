import os
import logging

# Security configuration
# TODO: In production, ensure SECRET_KEY is set via environment variable
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-here")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

if SECRET_KEY == "your-secret-key-here":
    logging.warning(
        "SECRET_KEY is using the default value. "
        "For security, please set a unique SECRET_KEY in your environment variables."
    )

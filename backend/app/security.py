import hashlib
import logging
import secrets
from datetime import timedelta

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .config import ACCESS_TOKEN_EXPIRE_MINUTES, ALGORITHM, SECRET_KEY
from .database import get_session
from .models.login_session import LoginSession
from .models.user import User
from .utils import utcnow

# OAuth2 scheme for token authentication
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

# The refresh token's cookie. Sent only to the auth endpoints, never readable by scripts, and never sent with a request
# another site starts, so the other endpoints, which read only the bearer token, need no CSRF protection.
REFRESH_COOKIE_NAME = "refresh_token"
REFRESH_COOKIE_PATH = "/api/auth"

logger = logging.getLogger(__name__)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash."""
    try:
        if not plain_password or not hashed_password:
            return False
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except (ValueError, TypeError, AttributeError) as exc:
        logger.warning("Password verification error: %s", exc)
        return False


def get_password_hash(password: str) -> str:
    """Generate password hash."""
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password.encode("utf-8"), salt)
    return hashed.decode("utf-8")


def new_refresh_token() -> str:
    """A random refresh token. It is unguessable, so a fast hash of it is safe to store."""
    return secrets.token_urlsafe(32)


def hash_refresh_token(refresh_token: str) -> str:
    return hashlib.sha256(refresh_token.encode()).hexdigest()


def create_access_token(user_id: int, login_session_id: int, expires_delta: timedelta | None = None) -> str:
    """Create a JWT access token for a user's login session.

    The subject is the user's id, which never changes; a login can be renamed and later taken by someone else. The
    session id lets logout and password changes end the token before it expires.
    """
    expire = utcnow() + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    claims = {"sub": str(user_id), "sid": login_session_id, "exp": expire}
    return jwt.encode(claims, SECRET_KEY, algorithm=ALGORITHM)


def get_current_login_session(
    token: str = Depends(oauth2_scheme), session: Session = Depends(get_session)
) -> LoginSession:
    """The login session the request's access token belongs to, if it has not ended."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
        login_session_id = int(payload["sid"])
    except jwt.InvalidTokenError, KeyError, TypeError, ValueError:
        raise credentials_exception from None

    login_session = session.get(LoginSession, login_session_id)
    if login_session is None or login_session.user_id != user_id or login_session.expires_at <= utcnow():
        raise credentials_exception
    return login_session


def get_current_user(login_session: LoginSession = Depends(get_current_login_session)) -> User:
    """Get current authenticated user."""
    return login_session.user

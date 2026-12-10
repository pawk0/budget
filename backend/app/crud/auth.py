from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..config import REFRESH_TOKEN_EXPIRE_DAYS
from ..exceptions import InvalidInputError
from ..models.login_session import LoginSession
from ..models.user import User
from ..security import get_password_hash, hash_refresh_token, new_refresh_token, verify_password
from ..utils import utcnow
from . import users as user_crud

REFRESH_TOKEN_LIFETIME = timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)


def authenticate_user(session: Session, username: str, password: str) -> User | None:
    """Return the user if the login and password match, otherwise None."""
    user = user_crud.get_user_by_login(session, username)
    if not user or not verify_password(password, user.password_hash):
        return None
    return user


def create_login_session(session: Session, user: User) -> tuple[LoginSession, str]:
    """Sign the user in: a new login session and the refresh token that renews it, which is stored only as its hash.

    The user's expired sessions are deleted on the way.
    """
    now = utcnow()
    session.execute(delete(LoginSession).where(LoginSession.user_id == user.id, LoginSession.expires_at <= now))
    refresh_token = new_refresh_token()
    login_session = LoginSession(
        user_id=user.id, refresh_token_hash=hash_refresh_token(refresh_token), expires_at=now + REFRESH_TOKEN_LIFETIME
    )
    session.add(login_session)
    session.flush()
    return login_session, refresh_token


def refresh_login_session(session: Session, refresh_token: str) -> LoginSession | None:
    """The unexpired session `refresh_token` renews, its expiry moved forward; None if there is none.

    The token itself stays the same: rotating it on each refresh would sign out every other tab of the browser that
    refreshes at the same moment.
    """
    statement = select(LoginSession).where(LoginSession.refresh_token_hash == hash_refresh_token(refresh_token))
    login_session = session.scalars(statement).first()
    now = utcnow()
    if login_session is None or login_session.expires_at <= now:
        return None
    login_session.expires_at = now + REFRESH_TOKEN_LIFETIME
    return login_session


def end_login_session(session: Session, refresh_token: str) -> None:
    """Sign out the session `refresh_token` belongs to, if any; its access tokens stop working too."""
    session.execute(delete(LoginSession).where(LoginSession.refresh_token_hash == hash_refresh_token(refresh_token)))


def change_password(session: Session, login_session: LoginSession, current_password: str, new_password: str) -> None:
    """Change the user's password if `current_password` is right, and sign out every other session of the user.

    Asking for the current password means a stolen access token is not enough to take over the account, and ending
    the other sessions signs out whoever took it.
    """
    user = login_session.user
    if not verify_password(current_password, user.password_hash):
        raise InvalidInputError("Current password is incorrect")
    user.password_hash = get_password_hash(new_password)
    session.execute(delete(LoginSession).where(LoginSession.user_id == user.id, LoginSession.id != login_session.id))

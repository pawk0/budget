from sqlalchemy.orm import Session

from ..models.user import User
from ..security import verify_password
from . import users as user_crud


def authenticate_user(session: Session, username: str, password: str) -> User | None:
    """Return the user if the login and password match, otherwise None."""
    user = user_crud.get_user_by_login(session, username)
    if not user or not verify_password(password, user.password_hash):
        return None
    return user

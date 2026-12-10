"""Shared FastAPI dependencies, as `Annotated` aliases for endpoint signatures."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from .database import get_session
from .models.login_session import LoginSession
from .models.user import User
from .security import get_current_login_session, get_current_user


def get_current_user_id(current_user: User = Depends(get_current_user)) -> int:
    return current_user.id


SessionDep = Annotated[Session, Depends(get_session)]
CurrentLoginSessionDep = Annotated[LoginSession, Depends(get_current_login_session)]
CurrentUserDep = Annotated[User, Depends(get_current_user)]
UserIdDep = Annotated[int, Depends(get_current_user_id)]

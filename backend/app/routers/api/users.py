from fastapi import APIRouter, status

from ...crud import auth as auth_crud
from ...crud import users as user_crud
from ...dependencies import CurrentLoginSessionDep, CurrentUserDep, SessionDep
from ...schemas.user import PasswordChange, UserCreate, UserResponse, UserUpdate
from ...utils import commit, commit_and_refresh
from .errors import error_response

router = APIRouter(prefix="/users", tags=["users"])


@router.post(
    "",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    responses={400: error_response("The login is already taken")},
)
def create_user(user: UserCreate, session: SessionDep):
    """Create a new user, who starts with a base currency and a default set of categories."""

    db_item = user_crud.create_user(session=session, user=user)
    return commit_and_refresh(session, db_item)


@router.get("/me", response_model=UserResponse)
def get_me(current_user: CurrentUserDep):
    """Get current user information."""
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_me(
    user_update: UserUpdate,
    current_user: CurrentUserDep,
    session: SessionDep,
):
    """Update the current user."""
    db_item = user_crud.update_user(session, user_update, current_user)
    return commit_and_refresh(session, db_item)


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    password_change: PasswordChange, login_session: CurrentLoginSessionDep, session: SessionDep
) -> None:
    """Change the password, given the current one. Signs out every other session; this one stays signed in."""
    auth_crud.change_password(session, login_session, password_change.current_password, password_change.new_password)
    commit(session)

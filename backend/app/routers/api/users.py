from fastapi import APIRouter, status

from ...crud import users as user_crud
from ...dependencies import CurrentUserDep, SessionDep
from ...schemas.user import UserCreate, UserResponse, UserUpdate
from ...utils import commit_and_refresh

router = APIRouter(prefix="/users", tags=["users"])


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(user: UserCreate, session: SessionDep):
    """Create a new user."""

    db_item = user_crud.create_user(session=session, user=user)
    return commit_and_refresh(session, db_item)


@router.get("/me", response_model=UserResponse)
def read_users_me(current_user: CurrentUserDep):
    """Get current user information."""
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_user(
    user_update: UserUpdate,
    current_user: CurrentUserDep,
    session: SessionDep,
):
    """Update a user."""
    db_item = user_crud.update_user(session, user_update, current_user)
    return commit_and_refresh(session, db_item)

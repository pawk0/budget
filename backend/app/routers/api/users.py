from typing import Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.database import get_session
from backend.app.schemas import UserCreate, UserResponse, UserUpdate
from backend.app.models import User
from backend.app.security import get_current_user
from backend.app.crud import users as user_crud
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/users",
    tags=["users"]
)


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
        user: UserCreate,
        session: Session = Depends(get_session)
):
    """Create a new user."""

    with transactional_session(session, error_message="Failed to create User"):
        db_item = user_crud.create_user(session=session, user=user)
    session.refresh(db_item)
    return db_item


@router.get("/me", response_model=UserResponse)
def read_users_me(
        current_user: Annotated[User, Depends(get_current_user)]
):
    """Get current user information."""
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_user(
        user_update: UserUpdate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Update a user."""
    with transactional_session(session, error_message="Failed to update User"):
        db_item = user_crud.update_user(session, user_update, current_user)
    session.refresh(db_item)
    return db_item

from typing import Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from ..database import get_session
from ..schemas import UserCreate, UserResponse, UserUpdate
from ..models import User
from ..security import get_current_user
from ..crud import user as user_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/users",
    tags=["users"]
)


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
        user: UserCreate,
        session: Session = Depends(get_session)
):
    """Create a new user."""

    with transactional_session(session, error_message="Failed to create User"):
        db_item = user_crud.create_user(session=session, user=user)
    session.refresh(db_item)
    return db_item


@router.get("/me", response_model=UserResponse)
async def read_users_me(
        current_user: Annotated[User, Depends(get_current_user)]
):
    """Get current user information."""
    return current_user


@router.patch("/me", response_model=UserResponse)
async def update_user(
        user_update: UserUpdate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Update a user."""
    with transactional_session(session, error_message="Failed to update User"):
        db_item = user_crud.update_user(session, user_update, current_user)
    session.refresh(db_item)
    return db_item

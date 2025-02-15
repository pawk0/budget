from typing import Annotated
from fastapi import APIRouter, Depends
from sqlmodel import Session
from ..database import get_session
from ..schemas.schemas import UserCreate, UserResponse
from ..models.models import User
from ..security import get_current_user
from ..crud import user as user_crud

router = APIRouter(
    prefix="/users",
    tags=["users"]
)

@router.post("/", response_model=UserResponse)
async def create_user(
    user: UserCreate,
    session: Session = Depends(get_session)
):
    """Create a new user."""
    return user_crud.create_user(session=session, user=user)

@router.get("/me", response_model=UserResponse)
async def read_users_me(
    current_user: Annotated[User, Depends(get_current_user)]
):
    """Get current user information."""
    return current_user 
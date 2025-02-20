from typing import Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session
from ..database import get_session
from ..models import User
from ..schemas import IncomeCategoryCreate, IncomeCategoryResponse, IncomeCategoryUpdate
from ..security import get_current_user
from ..crud import income_category as income_category_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/income-categories",
    tags=["income categories"]
)


@router.get("/{category_id}", response_model=IncomeCategoryResponse)
async def get_income_category(
        category_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get a specific income category by ID."""
    return income_category_crud.get_income_category(session, current_user.id, category_id)


@router.get("", response_model=list[IncomeCategoryResponse])
async def get_income_categories(
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get all income categories for the current user."""
    return income_category_crud.get_income_categories(session, current_user.id)


@router.post("", response_model=IncomeCategoryResponse, status_code=status.HTTP_201_CREATED)
async def create_income_category(
        category: IncomeCategoryCreate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Create a new income category."""
    with transactional_session(session, error_message="Failed to create Income Category."):
        db_item = income_category_crud.create_income_category(session, current_user.id, category)
    session.refresh(db_item)
    return db_item


@router.patch("/{category_id}", response_model=IncomeCategoryResponse)
async def update_income_category(
        category_id: int,
        category_update: IncomeCategoryUpdate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Update an income category."""
    with transactional_session(session, error_message="Failed to update Income Category"):
        db_item = income_category_crud.update_income_category(
            session,
            current_user.id,
            category_id,
            category_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_income_category(
        category_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Delete an income category."""
    with transactional_session(session, error_message="Failed to delete Income Category.") as session:
        income_category_crud.delete_income_category(session, current_user.id, category_id)

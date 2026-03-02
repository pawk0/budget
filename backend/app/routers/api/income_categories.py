from fastapi import APIRouter, Depends, status
from sqlmodel import Session
from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import IncomeCategoryCreate, IncomeCategoryResponse, IncomeCategoryUpdate
from backend.app.crud import income_categories as income_category_crud
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/income-categories",
    tags=["income categories"]
)


@router.get("/{category_id}", response_model=IncomeCategoryResponse)
def get_income_category(
        category_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific income category by ID."""
    return income_category_crud.get_income_category(session, user_id, category_id)


@router.get("", response_model=list[IncomeCategoryResponse])
def get_income_categories(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all income categories for the current user."""
    return income_category_crud.get_income_categories(session, user_id)


@router.post("", response_model=IncomeCategoryResponse, status_code=status.HTTP_201_CREATED)
def create_income_category(
        category: IncomeCategoryCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new income category."""
    with transactional_session(session, error_message="Failed to create Income Category."):
        db_item = income_category_crud.create_income_category(session, user_id, category)
    session.refresh(db_item)
    return db_item


@router.patch("/{category_id}", response_model=IncomeCategoryResponse)
def update_income_category(
        category_id: int,
        category_update: IncomeCategoryUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update an income category."""
    with transactional_session(session, error_message="Failed to update Income Category"):
        db_item = income_category_crud.update_income_category(
            session,
            user_id,
            category_id,
            category_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_income_category(
        category_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete an income category."""
    with transactional_session(session, error_message="Failed to delete Income Category.") as session:
        income_category_crud.delete_income_category(session, user_id, category_id)

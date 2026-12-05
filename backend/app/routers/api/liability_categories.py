from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.crud import liability_categories as liability_category_crud
from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import LiabilityCategoryCreate, LiabilityCategoryResponse, LiabilityCategoryUpdate
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/liability-categories",
    tags=["liability categories"]
)


@router.get("/{category_id}", response_model=LiabilityCategoryResponse)
def get_liability_category(
        category_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific liability category by ID."""
    return liability_category_crud.get_liability_category(session, user_id, category_id)


@router.get("", response_model=list[LiabilityCategoryResponse])
def get_liability_categories(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all liability categories for the current user."""
    return liability_category_crud.get_liability_categories(session, user_id)


@router.post("", response_model=LiabilityCategoryResponse, status_code=status.HTTP_201_CREATED)
def create_liability_category(
        category: LiabilityCategoryCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new liability category."""
    with transactional_session(session, error_message="Failed to create Liability Category."):
        db_item = liability_category_crud.create_liability_category(session, user_id, category)
    session.refresh(db_item)
    return db_item


@router.patch("/{category_id}", response_model=LiabilityCategoryResponse)
def update_liability_category(
        category_id: int,
        category_update: LiabilityCategoryUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update a liability category."""
    with transactional_session(session, error_message="Failed to update Liability Category"):
        db_item = liability_category_crud.update_liability_category(
            session,
            user_id,
            category_id,
            category_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_liability_category(
        category_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete a liability category."""
    with transactional_session(session, error_message="Failed to delete Liability Category."):
        liability_category_crud.delete_liability_category(session, user_id, category_id)

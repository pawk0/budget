from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.crud import liabilities as liability_crud
from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import LiabilityCreate, LiabilityResponse, LiabilityUpdate
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/liabilities",
    tags=["liabilities"]
)


@router.get("/{liability_id}", response_model=LiabilityResponse)
def get_liability(
        liability_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific liability by ID."""
    return liability_crud.get_liability(session, user_id, liability_id)


@router.get("", response_model=list[LiabilityResponse])
def get_liabilities(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all liabilities for the current user."""
    return liability_crud.get_liabilities(session, user_id)


@router.post("", response_model=LiabilityResponse, status_code=status.HTTP_201_CREATED)
def create_liability(
        liability: LiabilityCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new liability."""
    with transactional_session(session, error_message="Failed to create Liability."):
        db_item = liability_crud.create_liability(session, user_id, liability)
    session.refresh(db_item)
    return db_item


@router.patch("/{liability_id}", response_model=LiabilityResponse)
def update_liability(
        liability_id: int,
        liability_update: LiabilityUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update a liability."""
    with transactional_session(session, error_message="Failed to update Liability"):
        db_item = liability_crud.update_liability(
            session,
            user_id,
            liability_id,
            liability_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{liability_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_liability(
        liability_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete a liability."""
    with transactional_session(session, error_message="Failed to delete Liability."):
        liability_crud.delete_liability(session, user_id, liability_id)

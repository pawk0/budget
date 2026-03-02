from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import IncomeCreate, IncomeResponse, IncomeUpdate
from backend.app.crud import incomes as income_crud
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/incomes",
    tags=["incomes"]
)


@router.get("/{income_id}", response_model=IncomeResponse)
def get_income(
        income_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific income by ID."""
    return income_crud.get_income(session, user_id, income_id)


@router.get("", response_model=list[IncomeResponse])
def get_incomes(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all incomes for the current user."""
    return income_crud.get_incomes(session, user_id)


@router.post("", response_model=IncomeResponse, status_code=status.HTTP_201_CREATED)
def create_income(
        income: IncomeCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new income."""
    with transactional_session(session, error_message="Failed to create Income"):
        db_item = income_crud.create_income(session, user_id, income)
    session.refresh(db_item)
    return db_item


@router.patch("/{income_id}", response_model=IncomeResponse)
def update_income(
        income_id: int,
        income_update: IncomeUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update an income."""
    with transactional_session(session, error_message="Failed to update Income"):
        db_item = income_crud.update_income(
            session,
            user_id,
            income_id,
            income_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{income_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_income(
        income_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
) -> None:
    """Delete an income."""
    with transactional_session(session, error_message="Failed to delete Income"):
        income_crud.delete_income(session, user_id, income_id)

from typing import Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from ..database import get_session
from ..models import User
from ..schemas import IncomeCreate, IncomeResponse, IncomeUpdate
from ..security import get_current_user
from ..crud import income as income_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/incomes",
    tags=["incomes"]
)


@router.get("/{income_id}", response_model=IncomeResponse)
async def get_income(
        income_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get a specific income by ID."""
    return income_crud.get_income(session, current_user.id, income_id)


@router.get("", response_model=list[IncomeResponse])
async def get_incomes(
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get all incomes for the current user."""
    return income_crud.get_incomes(session, current_user.id)


@router.post("", response_model=IncomeResponse, status_code=status.HTTP_201_CREATED)
async def create_income(
        income: IncomeCreate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Create a new income."""
    with transactional_session(session, error_message="Failed to create Income"):
        db_item = income_crud.create_income(session, current_user.id, income)
    session.refresh(db_item)
    return db_item


@router.patch("/{income_id}", response_model=IncomeResponse)
async def update_income(
        income_id: int,
        income_update: IncomeUpdate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Update an income."""
    with transactional_session(session, error_message="Failed to update Income"):
        db_item = income_crud.update_income(
            session,
            current_user.id,
            income_id,
            income_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{income_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_income(
        income_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
) -> None:
    """Delete an income."""
    with transactional_session(session, error_message="Failed to delete Income"):
        income_crud.delete_income(session, current_user.id, income_id)

from typing import Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from ..database import get_session
from ..models import User
from ..schemas import CurrencyCreate, CurrencyResponse, CurrencyUpdate
from ..security import get_current_user
from ..crud import currency as currency_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/currencies",
    tags=["currencies"]
)


# TODO endpoint for updating currency exchange rates for one currency or all currencies, remember to exclude base


@router.get("/{currency_id}", response_model=CurrencyResponse)
async def get_currency(
        currency_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get a specific currency by ID."""
    return currency_crud.get_currency(session, current_user.id, currency_id)


@router.get("/", response_model=list[CurrencyResponse])
async def get_currencies(
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get all currencies for the current user."""
    return currency_crud.get_currencies(session, current_user.id)


@router.post("/", response_model=CurrencyResponse, status_code=status.HTTP_201_CREATED)
async def create_currency(
        currency: CurrencyCreate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Create a new currency."""
    with transactional_session(session, error_message="Failed to create Currency"):
        db_item = currency_crud.create_currency(session, current_user, currency)
    session.refresh(db_item)
    return db_item


@router.patch("/{currency_id}", response_model=CurrencyResponse)
async def update_currency(
        currency_id: int,
        currency_update: CurrencyUpdate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Update a currency."""
    with transactional_session(session, error_message="Failed to update Currency"):
        db_item = currency_crud.update_currency(
            session,
            current_user.id,
            currency_id,
            currency_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{currency_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_currency(
        currency_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Delete a currency."""
    with transactional_session(session, error_message="Failed to delete Currency"):
        currency_crud.delete_currency(session, current_user.id, currency_id)

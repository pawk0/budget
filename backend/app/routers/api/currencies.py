from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import CurrencyCreate, CurrencyResponse, CurrencyUpdate
from backend.app.crud import currencies as currency_crud
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/currencies",
    tags=["currencies"]
)


# TODO endpoint for updating currency exchange rates for one currency or all currencies, remember to exclude base and custom


@router.get("/{currency_id}", response_model=CurrencyResponse)
def get_currency(
        currency_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific currency by ID."""
    return currency_crud.get_currency(session, user_id, currency_id)


@router.get("/", response_model=list[CurrencyResponse])
def get_currencies(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all currencies for the current user."""
    return currency_crud.get_currencies(session, user_id)


@router.post("/", response_model=CurrencyResponse, status_code=status.HTTP_201_CREATED)
def create_currency(
        currency: CurrencyCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new currency."""
    with transactional_session(session, error_message="Failed to create Currency"):
        db_item = currency_crud.create_currency(session, user_id, currency)
    session.refresh(db_item)
    return db_item


@router.patch("/{currency_id}", response_model=CurrencyResponse)
def update_currency(
        currency_id: int,
        currency_update: CurrencyUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update a currency."""
    with transactional_session(session, error_message="Failed to update Currency"):
        db_item = currency_crud.update_currency(
            session,
            user_id,
            currency_id,
            currency_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{currency_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_currency(
        currency_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete a currency."""
    with transactional_session(session, error_message="Failed to delete Currency"):
        currency_crud.delete_currency(session, user_id, currency_id)

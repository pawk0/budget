from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import (
    CurrencyCreate,
    CurrencyResponse,
    CurrencyUpdate,
    CurrencyBulkRateUpdate
)
from backend.app.crud import currencies as currency_crud
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/currencies",
    tags=["currencies"]
)


@router.post("/update-rates", response_model=list[CurrencyResponse])
def update_currency_rates(
        bulk_update: CurrencyBulkRateUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update currency exchange rates for multiple currencies, excluding base and custom ones."""
    with transactional_session(session, error_message="Failed to update currency rates"):
        updated_currencies = currency_crud.update_currency_rates(
            session,
            user_id,
            bulk_update
        )

    # Refresh updated items using a single bulk query to avoid N+1 queries
    if updated_currencies:
        from sqlmodel import select
        from backend.app.models import Currency
        ids = [c.id for c in updated_currencies]
        statement = select(Currency).where(Currency.id.in_(ids))
        updated_currencies = session.exec(statement).all()

    return updated_currencies


@router.get("/{currency_id}", response_model=CurrencyResponse)
def get_currency(
        currency_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific currency by ID."""
    return currency_crud.get_currency(session, user_id, currency_id)


@router.get("", response_model=list[CurrencyResponse])
def get_currencies(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all currencies for the current user."""
    return currency_crud.get_currencies(session, user_id)


@router.post("", response_model=CurrencyResponse, status_code=status.HTTP_201_CREATED)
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

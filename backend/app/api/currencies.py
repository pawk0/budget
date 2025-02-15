from typing import Annotated, List
from fastapi import APIRouter, Depends
from sqlmodel import Session
from ..database import get_session
from ..models.models import User
from ..schemas.schemas import CurrencyCreate, CurrencyResponse, CurrencyUpdate
from ..security import get_current_user
from ..crud import currency as currency_crud

router = APIRouter(
    prefix="/currencies",
    tags=["currencies"]
)

@router.get("/", response_model=List[CurrencyResponse])
async def get_currencies(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get all currencies for the current user."""
    return currency_crud.get_currencies(session, current_user.id)

@router.get("/{currency_id}", response_model=CurrencyResponse)
async def get_currency(
    currency_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get a specific currency by ID."""
    return currency_crud.get_currency(session, current_user.id, currency_id)

@router.post("/", response_model=CurrencyResponse)
async def create_currency(
    currency: CurrencyCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Create a new currency."""
    return currency_crud.create_currency(session, current_user, currency)

@router.patch("/{currency_id}", response_model=CurrencyResponse)
async def update_currency(
    currency_id: int,
    currency_update: CurrencyUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Update a currency."""
    return currency_crud.update_currency(
        session,
        current_user.id,
        currency_id,
        currency_update
    )

@router.delete("/{currency_id}")
async def delete_currency(
    currency_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Delete a currency."""
    currency_crud.delete_currency(session, current_user.id, currency_id)
    return {"status": "success"} 
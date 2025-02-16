from typing import Annotated, List
from fastapi import APIRouter, Depends
from sqlmodel import Session
from ..database import get_session
from ..models.models import User
from ..schemas.schemas import CardCreate, CardResponse, CardUpdate
from ..security import get_current_user
from ..crud import card as card_crud

router = APIRouter(
    prefix="/cards",
    tags=["cards"]
)

@router.get("/", response_model=List[CardResponse])
async def get_cards(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get all cards for the current user."""
    return card_crud.get_cards(session, current_user.id)

@router.get("/{card_id}", response_model=CardResponse)
async def get_card(
    card_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get a specific card by ID."""
    return card_crud.get_card(session, current_user.id, card_id)

@router.post("/", response_model=CardResponse)
async def create_card(
    card: CardCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Create a new card."""
    return card_crud.create_card(session, current_user.id, card)

@router.patch("/{card_id}", response_model=CardResponse)
async def update_card(
    card_id: int,
    card_update: CardUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Update a card."""
    return card_crud.update_card(
        session,
        current_user.id,
        card_id,
        card_update
    )

@router.delete("/{card_id}")
async def delete_card(
    card_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Delete a card."""
    card_crud.delete_card(session, current_user.id, card_id)
    return {"status": "success"} 
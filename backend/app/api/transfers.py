from typing import Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from ..database import get_session
from ..models import User
from ..schemas import TransferCreate, TransferResponse, TransferUpdate
from ..security import get_current_user
from ..crud import transfer as transfer_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/transfers",
    tags=["transfers"]
)


@router.get("/{transfer_id}", response_model=TransferResponse)
async def get_transfer(
        transfer_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get a specific transfer by ID."""
    return transfer_crud.get_transfer(session, current_user.id, transfer_id)


@router.get("", response_model=list[TransferResponse])
async def get_transfers(
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get all transfers for the current user."""
    return transfer_crud.get_transfers(session, current_user.id)


@router.post("", response_model=TransferResponse, status_code=status.HTTP_201_CREATED)
async def create_transfer(
        transfer: TransferCreate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Create a new transfer."""
    with transactional_session(session, error_message="Failed to create Transfer."):
        db_item = transfer_crud.create_transfer(session, current_user.id, transfer)
    session.refresh(db_item)
    return db_item


@router.patch("/{transfer_id}", response_model=TransferResponse)
async def update_transfer(
        transfer_id: int,
        transfer_update: TransferUpdate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Update a transfer."""
    with transactional_session(session, error_message="Failed to update Transfer."):
        db_item = transfer_crud.update_transfer(
            session,
            current_user.id,
            transfer_id,
            transfer_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{transfer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_transfer(
        transfer_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
) -> None:
    """Delete a transfer."""
    with transactional_session(session, error_message="Failed to delete Transfer"):
        transfer_crud.delete_transfer(session, current_user.id, transfer_id)

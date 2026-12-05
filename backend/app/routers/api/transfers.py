from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.crud import transfers as transfer_crud
from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import TransferCreate, TransferResponse, TransferUpdate
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/transfers",
    tags=["transfers"]
)


@router.get("/{transfer_id}", response_model=TransferResponse)
def get_transfer(
        transfer_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific transfer by ID."""
    return transfer_crud.get_transfer(session, user_id, transfer_id)


@router.get("", response_model=list[TransferResponse])
def get_transfers(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all transfers for the current user."""
    return transfer_crud.get_transfers(session, user_id)


@router.post("", response_model=TransferResponse, status_code=status.HTTP_201_CREATED)
def create_transfer(
        transfer: TransferCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new transfer."""
    with transactional_session(session, error_message="Failed to create Transfer."):
        db_item = transfer_crud.create_transfer(session, user_id, transfer)
    session.refresh(db_item)
    return db_item


@router.patch("/{transfer_id}", response_model=TransferResponse)
def update_transfer(
        transfer_id: int,
        transfer_update: TransferUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update a transfer."""
    with transactional_session(session, error_message="Failed to update Transfer."):
        db_item = transfer_crud.update_transfer(
            session,
            user_id,
            transfer_id,
            transfer_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{transfer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transfer(
        transfer_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
) -> None:
    """Delete a transfer."""
    with transactional_session(session, error_message="Failed to delete Transfer"):
        transfer_crud.delete_transfer(session, user_id, transfer_id)

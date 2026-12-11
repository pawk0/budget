from typing import Annotated

from fastapi import APIRouter, Query, status

from ...crud import transfers as transfer_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.transfer import TransferCreate, TransferListQuery, TransferPage, TransferResponse, TransferUpdate
from ...utils import commit, commit_and_refresh

router = APIRouter(prefix="/transfers", tags=["transfers"])


@router.get("/{transfer_id}", response_model=TransferResponse)
def get_transfer(transfer_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific transfer by ID."""
    return transfer_crud.get_transfer(session, user_id, transfer_id)


@router.get("", response_model=TransferPage)
def get_transfers(query: Annotated[TransferListQuery, Query()], user_id: UserIdDep, session: SessionDep):
    """List the current user's transfers a page at a time, newest first unless `order` says otherwise.

    The parameters filter the list; `total` counts the matching transfers on all pages.
    """
    return transfer_crud.get_transfers(session, user_id, query)


@router.post("", response_model=TransferResponse, status_code=status.HTTP_201_CREATED)
def create_transfer(transfer: TransferCreate, user_id: UserIdDep, session: SessionDep):
    """Create a transfer, with any of its tags: all of them are stored, or none."""
    db_item = transfer_crud.create_transfer(session, user_id, transfer)
    return commit_and_refresh(session, db_item)


@router.patch("/{transfer_id}", response_model=TransferResponse)
def update_transfer(
    transfer_id: int,
    transfer_update: TransferUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a transfer."""
    db_item = transfer_crud.update_transfer(session, user_id, transfer_id, transfer_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{transfer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transfer(transfer_id: int, user_id: UserIdDep, session: SessionDep) -> None:
    """Delete a transfer."""
    transfer_crud.delete_transfer(session, user_id, transfer_id)
    commit(session)

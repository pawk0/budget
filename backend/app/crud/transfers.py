from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from ..models import BankAccount, Transfer
from ..schemas import TransferCreate, TransferUpdate


def get_transfer(session: Session, user_id: int, transfer_id: int) -> Transfer:
    """Get a specific transfer by ID for a user."""
    statement = select(Transfer).where(Transfer.user_id == user_id, Transfer.id == transfer_id)
    transfer = session.scalars(statement).first()

    if not transfer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transfer not found")
    return transfer


def get_transfers(session: Session, user_id: int) -> Sequence[Transfer]:
    """Get all transfers for a user."""
    # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
    statement = (
        select(Transfer)
        .where(Transfer.user_id == user_id)
        .options(
            joinedload(Transfer.user),
            joinedload(Transfer.from_account).joinedload(BankAccount.currency),
            joinedload(Transfer.to_account).joinedload(BankAccount.currency),
            selectinload(Transfer.tags),
        )
    )
    transfers = session.scalars(statement).all()
    return transfers


def validate_transfer_accounts(
    session: Session, user_id: int, from_account_id: int, to_account_id: int
) -> tuple[BankAccount, BankAccount]:
    """Validate source and destination bank accounts belong to user."""
    # Validate source account
    from_account_statement = select(BankAccount).where(
        BankAccount.user_id == user_id, BankAccount.id == from_account_id
    )
    from_account = session.scalars(from_account_statement).first()

    if not from_account:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid source bank account")

    # Validate destination account
    to_account_statement = select(BankAccount).where(BankAccount.user_id == user_id, BankAccount.id == to_account_id)
    to_account = session.scalars(to_account_statement).first()

    if not to_account:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid destination bank account")

    # Check if accounts are different
    if from_account_id == to_account_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Source and destination accounts must be different"
        )

    return from_account, to_account


def create_transfer(session: Session, user_id: int, transfer: TransferCreate) -> Transfer:
    """Create a new transfer for a user."""
    # Validate accounts
    validate_transfer_accounts(session, user_id, transfer.from_account_id, transfer.to_account_id)

    db_transfer = Transfer(user_id=user_id, **transfer.model_dump())
    session.add(db_transfer)
    return db_transfer


def update_transfer(session: Session, user_id: int, transfer_id: int, transfer_update: TransferUpdate) -> Transfer:
    """Update a transfer."""
    db_transfer = get_transfer(session, user_id, transfer_id)

    # If accounts are being updated, validate them
    if transfer_update.from_account_id or transfer_update.to_account_id:
        validate_transfer_accounts(
            session,
            user_id,
            transfer_update.from_account_id or db_transfer.from_account_id,
            transfer_update.to_account_id or db_transfer.to_account_id,
        )

    # Update fields
    update_data = transfer_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_transfer, key, value)

    session.add(db_transfer)
    return db_transfer


def delete_transfer(session: Session, user_id: int, transfer_id: int) -> None:
    """Delete a transfer.

    This will automatically delete all associated transfer tags via cascade.
    """
    db_transfer = get_transfer(session, user_id, transfer_id)
    session.delete(db_transfer)

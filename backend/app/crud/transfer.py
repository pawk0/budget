from typing import List, Tuple
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import Transfer, BankAccount
from ..schemas import TransferCreate, TransferResponse, TransferUpdate

def get_transfer(session: Session, user_id: int, transfer_id: int) -> TransferResponse:
    """Get a specific transfer by ID for a user."""
    transfer = session.exec(
        select(Transfer).where(
            Transfer.user_id == user_id,
            Transfer.id == transfer_id
        )
    ).first()
    
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer not found"
        )
    return TransferResponse.model_validate(transfer)

def get_transfers(session: Session, user_id: int) -> List[TransferResponse]:
    """Get all transfers for a user."""
    transfers = session.exec(
        select(Transfer).where(Transfer.user_id == user_id)
    ).all()
    return [TransferResponse.model_validate(transfer) for transfer in transfers]

def validate_transfer_accounts(
    session: Session,
    user_id: int,
    from_account_id: int,
    to_account_id: int
) -> Tuple[BankAccount, BankAccount]:
    """Validate source and destination bank accounts belong to user."""
    # Validate source account
    from_account = session.exec(
        select(BankAccount).where(
            BankAccount.user_id == user_id,
            BankAccount.id == from_account_id
        )
    ).first()
    
    if not from_account:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid source bank account"
        )
    
    # Validate destination account
    to_account = session.exec(
        select(BankAccount).where(
            BankAccount.user_id == user_id,
            BankAccount.id == to_account_id
        )
    ).first()
    
    if not to_account:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid destination bank account"
        )
    
    # Check if accounts are different
    if from_account_id == to_account_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source and destination accounts must be different"
        )
    
    return from_account, to_account

def create_transfer(
    session: Session,
    user_id: int,
    transfer: TransferCreate
) -> TransferResponse:
    """Create a new transfer for a user."""
    # Validate accounts
    validate_transfer_accounts(
        session,
        user_id,
        transfer.from_account_id,
        transfer.to_account_id
    )
    
    db_transfer = Transfer(
        user_id=user_id,
        **transfer.model_dump()
    )
    session.add(db_transfer)
    session.commit()
    session.refresh(db_transfer)
    return TransferResponse.model_validate(db_transfer)

def update_transfer(
    session: Session,
    user_id: int,
    transfer_id: int,
    transfer_update: TransferUpdate
) -> TransferResponse:
    """Update a transfer."""
    db_transfer = get_transfer(session, user_id, transfer_id)
    
    # If accounts are being updated, validate them
    if transfer_update.from_account_id or transfer_update.to_account_id:
        validate_transfer_accounts(
            session,
            user_id,
            transfer_update.from_account_id or db_transfer.from_account_id,
            transfer_update.to_account_id or db_transfer.to_account_id
        )
    
    # Get the database model from the response model
    db_transfer_model = session.exec(
        select(Transfer).where(
            Transfer.user_id == user_id,
            Transfer.id == transfer_id
        )
    ).first()
    
    # Update fields
    update_data = transfer_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_transfer_model, key, value)
    
    session.add(db_transfer_model)
    session.commit()
    session.refresh(db_transfer_model)
    return TransferResponse.model_validate(db_transfer_model)

def delete_transfer(session: Session, user_id: int, transfer_id: int) -> None:
    """Delete a transfer.
    
    This will automatically delete all associated transfer tags via cascade.
    """
    db_transfer = get_transfer(session, user_id, transfer_id)
    session.delete(db_transfer)
    session.commit() 
from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import BankAccount, AccountGroup, Currency
from ..schemas import BankAccountCreate, BankAccountResponse, BankAccountUpdate

def get_bank_account(session: Session, user_id: int, account_id: int) -> BankAccount:
    """Get a specific bank account by ID for a user."""
    account = session.exec(
        select(BankAccount).where(
            BankAccount.user_id == user_id,
            BankAccount.id == account_id
        )
    ).first()
    
    if not account:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bank account not found"
        )
    return account

def get_bank_accounts(session: Session, user_id: int) -> List[BankAccount]:
    """Get all bank accounts for a user."""
    return session.exec(
        select(BankAccount).where(BankAccount.user_id == user_id)
    ).all()

def validate_account_data(
    session: Session,
    user_id: int,
    account_group_id: int,
    currency_id: int
) -> None:
    """Validate account group and currency belong to user."""
    group = session.exec(
        select(AccountGroup).where(
            AccountGroup.user_id == user_id,
            AccountGroup.id == account_group_id
        )
    ).first()
    
    if not group:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid account group"
        )
    
    currency = session.exec(
        select(Currency).where(
            Currency.user_id == user_id,
            Currency.id == currency_id
        )
    ).first()
    
    if not currency:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid currency"
        )

def create_bank_account(
    session: Session,
    user_id: int,
    account: BankAccountCreate
) -> BankAccountResponse:
    """Create a new bank account for a user."""
    # Validate account group and currency
    validate_account_data(session, user_id, account.account_group_id, account.currency_id)
    
    # Check if account with same name exists
    existing = session.exec(
        select(BankAccount).where(
            BankAccount.user_id == user_id,
            BankAccount.name == account.name
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bank account with this name already exists"
        )
    
    db_account = BankAccount(
        user_id=user_id,
        **account.model_dump()
    )
    session.add(db_account)
    session.commit()
    session.refresh(db_account)
    return BankAccountResponse.model_validate(db_account)

def update_bank_account(
    session: Session,
    user_id: int,
    account_id: int,
    account_update: BankAccountUpdate
) -> BankAccountResponse:
    """Update a bank account."""
    db_account = get_bank_account(session, user_id, account_id)
    
    # Validate account group and currency if they're being updated
    if account_update.account_group_id or account_update.currency_id:
        validate_account_data(
            session,
            user_id,
            account_update.account_group_id or db_account.account_group_id,
            account_update.currency_id or db_account.currency_id
        )
    
    # Check if update would create a duplicate name
    if account_update.name:
        existing = session.exec(
            select(BankAccount).where(
                BankAccount.user_id == user_id,
                BankAccount.id != account_id,
                BankAccount.name == account_update.name
            )
        ).first()
        
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bank account with this name already exists"
            )
    
    # Update fields
    update_data = account_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_account, key, value)
    
    session.add(db_account)
    session.commit()
    session.refresh(db_account)
    return BankAccountResponse.model_validate(db_account)

def delete_bank_account(session: Session, user_id: int, account_id: int) -> None:
    """Delete a bank account."""
    db_account = get_bank_account(session, user_id, account_id)
    
    # Check if account has any transactions
    if db_account.incomes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete bank account that has income transactions"
        )
    
    if db_account.transfers_from or db_account.transfers_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete bank account that has transfer transactions"
        )
    
    if db_account.expense_payment_splits:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete bank account that has expense transactions"
        )
    
    session.delete(db_account)
    session.commit() 
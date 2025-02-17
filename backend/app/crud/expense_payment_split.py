from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import ExpensePaymentSplit, Expense, BankAccount
from ..schemas import ExpensePaymentSplitCreate, ExpensePaymentSplitResponse, ExpensePaymentSplitUpdate

def get_expense_payment_split(session: Session, user_id: int, split_id: int) -> ExpensePaymentSplitResponse:
    """Get a specific expense payment split by ID for a user."""
    split = session.exec(
        select(ExpensePaymentSplit).where(
            ExpensePaymentSplit.user_id == user_id,
            ExpensePaymentSplit.id == split_id
        )
    ).first()
    
    if not split:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense payment split not found"
        )
    return ExpensePaymentSplitResponse.model_validate(split)

def get_expense_payment_splits(session: Session, user_id: int, expense_id: int) -> List[ExpensePaymentSplitResponse]:
    """Get all payment splits for a specific expense."""
    splits = session.exec(
        select(ExpensePaymentSplit).where(
            ExpensePaymentSplit.user_id == user_id,
            ExpensePaymentSplit.expense_id == expense_id
        )
    ).all()
    return [ExpensePaymentSplitResponse.model_validate(split) for split in splits]

def validate_expense_payment_split_data(
    session: Session,
    user_id: int,
    expense_id: int,
    bank_account_id: int
) -> tuple[Expense, BankAccount]:
    """Validate expense and bank account belong to user."""
    # Validate expense
    expense = session.exec(
        select(Expense).where(
            Expense.user_id == user_id,
            Expense.id == expense_id
        )
    ).first()
    
    if not expense:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense"
        )
    
    # Validate bank account
    bank_account = session.exec(
        select(BankAccount).where(
            BankAccount.user_id == user_id,
            BankAccount.id == bank_account_id
        )
    ).first()
    
    if not bank_account:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid bank account"
        )
    
    return expense, bank_account

def create_expense_payment_split(
    session: Session,
    user_id: int,
    split: ExpensePaymentSplitCreate
) -> ExpensePaymentSplitResponse:
    """Create a new expense payment split for a user."""
    # Validate references
    validate_expense_payment_split_data(
        session,
        user_id,
        split.expense_id,
        split.bank_account_id
    )
    
    # Check if bank account already has a split for this expense
    existing = session.exec(
        select(ExpensePaymentSplit).where(
            ExpensePaymentSplit.expense_id == split.expense_id,
            ExpensePaymentSplit.bank_account_id == split.bank_account_id
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bank account already has a payment split for this expense"
        )
    
    db_split = ExpensePaymentSplit(
        user_id=user_id,
        **split.model_dump()
    )
    session.add(db_split)
    session.commit()
    session.refresh(db_split)
    return ExpensePaymentSplitResponse.model_validate(db_split)

def update_expense_payment_split(
    session: Session,
    user_id: int,
    split_id: int,
    split_update: ExpensePaymentSplitUpdate
) -> ExpensePaymentSplitResponse:
    """Update an expense payment split."""
    db_split = get_expense_payment_split(session, user_id, split_id)
    
    # Update fields
    update_data = split_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_split, key, value)
    
    session.add(db_split)
    session.commit()
    session.refresh(db_split)
    return ExpensePaymentSplitResponse.model_validate(db_split)

def delete_expense_payment_split(session: Session, user_id: int, split_id: int) -> None:
    """Delete an expense payment split."""
    db_split = get_expense_payment_split(session, user_id, split_id)
    session.delete(db_split)
    session.commit() 
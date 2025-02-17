from typing import List, Tuple
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import Expense, Shop, Currency
from ..schemas import ExpenseCreate, ExpenseResponse, ExpenseUpdate

def get_expense(session: Session, user_id: int, expense_id: int) -> ExpenseResponse:
    """Get a specific expense by ID for a user."""
    expense = session.exec(
        select(Expense).where(
            Expense.user_id == user_id,
            Expense.id == expense_id
        )
    ).first()
    
    if not expense:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense not found"
        )
    return ExpenseResponse.model_validate(expense)

def get_expenses(session: Session, user_id: int) -> List[ExpenseResponse]:
    """Get all expenses for a user."""
    expenses = session.exec(
        select(Expense).where(Expense.user_id == user_id)
    ).all()
    return [ExpenseResponse.model_validate(expense) for expense in expenses]

def validate_expense_data(
    session: Session,
    user_id: int,
    shop_id: int,
    transaction_currency_id: int
) -> Tuple[Shop, Currency]:
    """Validate shop and currency belong to user."""
    # Validate shop
    shop = session.exec(
        select(Shop).where(
            Shop.user_id == user_id,
            Shop.id == shop_id
        )
    ).first()
    
    if not shop:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid shop"
        )
    
    # Validate currency
    currency = session.exec(
        select(Currency).where(
            Currency.user_id == user_id,
            Currency.id == transaction_currency_id
        )
    ).first()
    
    if not currency:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid currency"
        )
    
    return shop, currency

def create_expense(
    session: Session,
    user_id: int,
    expense: ExpenseCreate
) -> ExpenseResponse:
    """Create a new expense for a user."""
    # Validate references
    validate_expense_data(
        session,
        user_id,
        expense.shop_id,
        expense.transaction_currency_id
    )
    
    db_expense = Expense(
        user_id=user_id,
        **expense.model_dump()
    )
    session.add(db_expense)
    session.commit()
    session.refresh(db_expense)
    return ExpenseResponse.model_validate(db_expense)

def update_expense(
    session: Session,
    user_id: int,
    expense_id: int,
    expense_update: ExpenseUpdate
) -> ExpenseResponse:
    """Update an expense."""
    db_expense = get_expense(session, user_id, expense_id)
    
    # If any of the references are being updated, validate them
    if expense_update.shop_id or expense_update.transaction_currency_id:
        validate_expense_data(
            session,
            user_id,
            expense_update.shop_id or db_expense.shop_id,
            expense_update.transaction_currency_id or db_expense.transaction_currency_id
        )
    
    # Update fields
    update_data = expense_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_expense, key, value)
    
    session.add(db_expense)
    session.commit()
    session.refresh(db_expense)
    return ExpenseResponse.model_validate(db_expense)

def delete_expense(session: Session, user_id: int, expense_id: int) -> None:
    """Delete an expense.
    
    This will automatically delete:
    - All expense items
    - All expense payment splits
    - All expense tags (via cascade)
    """
    db_expense = get_expense(session, user_id, expense_id)
    session.delete(db_expense)
    session.commit() 
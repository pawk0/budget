from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import Income, BankAccount, IncomeCategory, Currency
from ..schemas import IncomeCreate, IncomeResponse, IncomeUpdate

def get_income(session: Session, user_id: int, income_id: int) -> IncomeResponse:
    """Get a specific income by ID for a user."""
    income = session.exec(
        select(Income).where(
            Income.user_id == user_id,
            Income.id == income_id
        )
    ).first()
    
    if not income:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Income not found"
        )
    return IncomeResponse.model_validate(income)

def get_incomes(session: Session, user_id: int) -> List[IncomeResponse]:
    """Get all incomes for a user."""
    incomes = session.exec(
        select(Income).where(Income.user_id == user_id)
    ).all()
    return [IncomeResponse.model_validate(income) for income in incomes]

def validate_income_data(
    session: Session,
    user_id: int,
    bank_account_id: int,
    income_category_id: int,
    transaction_currency_id: int
) -> tuple[BankAccount, IncomeCategory, Currency]:
    """Validate bank account, income category, and currency belong to user."""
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
    
    # Validate income category
    income_category = session.exec(
        select(IncomeCategory).where(
            IncomeCategory.user_id == user_id,
            IncomeCategory.id == income_category_id
        )
    ).first()
    
    if not income_category:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid income category"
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
    
    return bank_account, income_category, currency

def create_income(
    session: Session,
    user_id: int,
    income: IncomeCreate
) -> IncomeResponse:
    """Create a new income for a user."""
    # Validate all references
    validate_income_data(
        session,
        user_id,
        income.bank_account_id,
        income.income_category_id,
        income.transaction_currency_id
    )
    
    db_income = Income(
        user_id=user_id,
        **income.model_dump()
    )
    session.add(db_income)
    session.commit()
    session.refresh(db_income)
    return IncomeResponse.model_validate(db_income)

def update_income(
    session: Session,
    user_id: int,
    income_id: int,
    income_update: IncomeUpdate
) -> IncomeResponse:
    """Update an income."""
    db_income = get_income(session, user_id, income_id)
    
    # If any of the references are being updated, validate them
    if (income_update.bank_account_id or 
        income_update.income_category_id or 
        income_update.transaction_currency_id):
        validate_income_data(
            session,
            user_id,
            income_update.bank_account_id or db_income.bank_account_id,
            income_update.income_category_id or db_income.income_category_id,
            income_update.transaction_currency_id or db_income.transaction_currency_id
        )
    
    # Update fields
    update_data = income_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_income, key, value)
    
    session.add(db_income)
    session.commit()
    session.refresh(db_income)
    return IncomeResponse.model_validate(db_income)

def delete_income(session: Session, user_id: int, income_id: int) -> None:
    """Delete an income.
    
    This will automatically delete all associated income tags via cascade.
    """
    db_income = get_income(session, user_id, income_id)
    session.delete(db_income)
    session.commit() 
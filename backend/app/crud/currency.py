from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import Currency, User
from ..schemas import CurrencyCreate, CurrencyUpdate

def get_currency(session: Session, user_id: int, currency_id: int) -> Currency:
    """Get a specific currency by ID for a user."""
    currency = session.exec(
        select(Currency).where(
            Currency.user_id == user_id,
            Currency.id == currency_id
        )
    ).first()
    
    if not currency:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Currency not found"
        )
    return currency

def get_currencies(session: Session, user_id: int) -> List[Currency]:
    """Get all currencies for a user."""
    return session.exec(
        select(Currency).where(Currency.user_id == user_id)
    ).all()

def create_currency(
    session: Session,
    user: User,
    currency: CurrencyCreate
) -> Currency:
    """Create a new currency for a user."""
    # Check if currency with same name or ISO code exists
    existing = session.exec(
        select(Currency).where(
            Currency.user_id == user.id,
            (Currency.name == currency.name) | (Currency.iso_code == currency.iso_code)
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Currency with this name or ISO code already exists"
        )
    
    db_currency = Currency(
        user_id=user.id,
        name=currency.name,
        iso_code=currency.iso_code,
        exchange_rate=currency.exchange_rate
    )
    session.add(db_currency)
    session.commit()
    session.refresh(db_currency)
    return db_currency

def update_currency(
    session: Session,
    user_id: int,
    currency_id: int,
    currency_update: CurrencyUpdate
) -> Currency:
    """Update a currency."""
    db_currency = get_currency(session, user_id, currency_id)
    
    # Check if update would create a duplicate
    if currency_update.name or currency_update.iso_code:
        existing = session.exec(
            select(Currency).where(
                Currency.user_id == user_id,
                Currency.id != currency_id,
                (
                    (Currency.name == currency_update.name)
                    if currency_update.name
                    else False
                ) | (
                    (Currency.iso_code == currency_update.iso_code)
                    if currency_update.iso_code
                    else False
                )
            )
        ).first()
        
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Currency with this name or ISO code already exists"
            )
    
    # Update fields
    update_data = currency_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_currency, key, value)
    
    session.add(db_currency)
    session.commit()
    session.refresh(db_currency)
    return db_currency

def delete_currency(session: Session, user_id: int, currency_id: int) -> None:
    """Delete a currency."""
    currency = get_currency(session, user_id, currency_id)
    
    # Check if this is user's base currency
    user = session.exec(
        select(User).where(User.base_currency_id == currency_id)
    ).first()
    
    if user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete base currency"
        )
    
    # Check for associated bank accounts
    if currency.bank_accounts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete currency that has associated bank accounts"
        )
    
    # Check for associated incomes
    if currency.incomes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete currency that has associated income transactions"
        )
    
    # Check for associated expenses
    if currency.expenses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete currency that has associated expense transactions"
        )
    
    session.delete(currency)
    session.commit() 
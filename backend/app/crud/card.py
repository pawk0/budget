from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import Card, BankAccount
from ..schemas.schemas import CardCreate, CardUpdate

def get_card(session: Session, user_id: int, card_id: int) -> Card:
    """Get a specific card by ID for a user."""
    card = session.exec(
        select(Card).where(
            Card.user_id == user_id,
            Card.id == card_id
        )
    ).first()
    
    if not card:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Card not found"
        )
    return card

def get_cards(session: Session, user_id: int) -> List[Card]:
    """Get all cards for a user."""
    return session.exec(
        select(Card).where(Card.user_id == user_id)
    ).all()

def validate_bank_account(
    session: Session,
    user_id: int,
    bank_account_id: int
) -> BankAccount:
    """Validate bank account belongs to user and has no card."""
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
    
    if bank_account.card:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bank account already has a card"
        )
    
    return bank_account

def create_card(
    session: Session,
    user_id: int,
    card: CardCreate
) -> Card:
    """Create a new card for a user."""
    # Validate bank account
    validate_bank_account(session, user_id, card.bank_account_id)
    
    # Check if card with same last four digits exists
    existing = session.exec(
        select(Card).where(
            Card.user_id == user_id,
            Card.last_four_digits == card.last_four_digits
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Card with these last four digits already exists"
        )
    
    db_card = Card(
        user_id=user_id,
        **card.model_dump()
    )
    session.add(db_card)
    session.commit()
    session.refresh(db_card)
    return db_card

def update_card(
    session: Session,
    user_id: int,
    card_id: int,
    card_update: CardUpdate
) -> Card:
    """Update a card."""
    db_card = get_card(session, user_id, card_id)
    
    # Validate bank account if it's being updated
    if card_update.bank_account_id:
        # First, check if the new bank account is valid
        new_bank_account = validate_bank_account(session, user_id, card_update.bank_account_id)
        
        # If valid, remove card from old bank account
        old_bank_account = db_card.bank_account
        old_bank_account.card = None
        session.add(old_bank_account)
        
        # Associate card with new bank account
        db_card.bank_account = new_bank_account
    
    # Check if update would create duplicate last four digits
    if card_update.last_four_digits:
        existing = session.exec(
            select(Card).where(
                Card.user_id == user_id,
                Card.id != card_id,
                Card.last_four_digits == card_update.last_four_digits
            )
        ).first()
        
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Card with these last four digits already exists"
            )
    
    # Update fields
    update_data = card_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        if key != 'bank_account_id':  # Skip as we handled it above
            setattr(db_card, key, value)
    
    session.add(db_card)
    session.commit()
    session.refresh(db_card)
    return db_card

def delete_card(session: Session, user_id: int, card_id: int) -> None:
    """Delete a card."""
    db_card = get_card(session, user_id, card_id)
    session.delete(db_card)
    session.commit() 
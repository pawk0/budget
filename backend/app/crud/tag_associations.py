from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import (
    Tag, Income, Transfer, Expense,
    IncomeTag, TransferTag, ExpenseTag
)
from ..schemas.schemas import (
    IncomeTagCreate, TransferTagCreate, ExpenseTagCreate
)

# Income Tag operations
def get_income_tags(session: Session, user_id: int, income_id: int) -> List[Tag]:
    """Get all tags for a specific income."""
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
    
    return [assoc.tag for assoc in income.income_tags]

def add_income_tag(
    session: Session,
    user_id: int,
    tag_assoc: IncomeTagCreate
) -> Tag:
    """Add a tag to an income."""
    # Validate income
    income = session.exec(
        select(Income).where(
            Income.user_id == user_id,
            Income.id == tag_assoc.income_id
        )
    ).first()
    
    if not income:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid income"
        )
    
    # Validate tag
    tag = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.id == tag_assoc.tag_id
        )
    ).first()
    
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid tag"
        )
    
    # Check if association already exists
    existing = session.exec(
        select(IncomeTag).where(
            IncomeTag.income_id == tag_assoc.income_id,
            IncomeTag.tag_id == tag_assoc.tag_id
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tag is already associated with this income"
        )
    
    # Create association
    db_assoc = IncomeTag(
        income_id=tag_assoc.income_id,
        tag_id=tag_assoc.tag_id
    )
    session.add(db_assoc)
    session.commit()
    return tag

def remove_income_tag(
    session: Session,
    user_id: int,
    income_id: int,
    tag_id: int
) -> None:
    """Remove a tag from an income."""
    # Validate ownership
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
    
    tag = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.id == tag_id
        )
    ).first()
    
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )
    
    # Find and delete association
    assoc = session.exec(
        select(IncomeTag).where(
            IncomeTag.income_id == income_id,
            IncomeTag.tag_id == tag_id
        )
    ).first()
    
    if not assoc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag is not associated with this income"
        )
    
    session.delete(assoc)
    session.commit()

# Transfer Tag operations
def get_transfer_tags(session: Session, user_id: int, transfer_id: int) -> List[Tag]:
    """Get all tags for a specific transfer."""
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
    
    return [assoc.tag for assoc in transfer.transfer_tags]

def add_transfer_tag(
    session: Session,
    user_id: int,
    tag_assoc: TransferTagCreate
) -> Tag:
    """Add a tag to a transfer."""
    # Validate transfer
    transfer = session.exec(
        select(Transfer).where(
            Transfer.user_id == user_id,
            Transfer.id == tag_assoc.transfer_id
        )
    ).first()
    
    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid transfer"
        )
    
    # Validate tag
    tag = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.id == tag_assoc.tag_id
        )
    ).first()
    
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid tag"
        )
    
    # Check if association already exists
    existing = session.exec(
        select(TransferTag).where(
            TransferTag.transfer_id == tag_assoc.transfer_id,
            TransferTag.tag_id == tag_assoc.tag_id
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tag is already associated with this transfer"
        )
    
    # Create association
    db_assoc = TransferTag(
        transfer_id=tag_assoc.transfer_id,
        tag_id=tag_assoc.tag_id
    )
    session.add(db_assoc)
    session.commit()
    return tag

def remove_transfer_tag(
    session: Session,
    user_id: int,
    transfer_id: int,
    tag_id: int
) -> None:
    """Remove a tag from a transfer."""
    # Validate ownership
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
    
    tag = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.id == tag_id
        )
    ).first()
    
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )
    
    # Find and delete association
    assoc = session.exec(
        select(TransferTag).where(
            TransferTag.transfer_id == transfer_id,
            TransferTag.tag_id == tag_id
        )
    ).first()
    
    if not assoc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag is not associated with this transfer"
        )
    
    session.delete(assoc)
    session.commit()

# Expense Tag operations
def get_expense_tags(session: Session, user_id: int, expense_id: int) -> List[Tag]:
    """Get all tags for a specific expense."""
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
    
    return [assoc.tag for assoc in expense.expense_tags]

def add_expense_tag(
    session: Session,
    user_id: int,
    tag_assoc: ExpenseTagCreate
) -> Tag:
    """Add a tag to an expense."""
    # Validate expense
    expense = session.exec(
        select(Expense).where(
            Expense.user_id == user_id,
            Expense.id == tag_assoc.expense_id
        )
    ).first()
    
    if not expense:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense"
        )
    
    # Validate tag
    tag = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.id == tag_assoc.tag_id
        )
    ).first()
    
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid tag"
        )
    
    # Check if association already exists
    existing = session.exec(
        select(ExpenseTag).where(
            ExpenseTag.expense_id == tag_assoc.expense_id,
            ExpenseTag.tag_id == tag_assoc.tag_id
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tag is already associated with this expense"
        )
    
    # Create association
    db_assoc = ExpenseTag(
        expense_id=tag_assoc.expense_id,
        tag_id=tag_assoc.tag_id
    )
    session.add(db_assoc)
    session.commit()
    return tag

def remove_expense_tag(
    session: Session,
    user_id: int,
    expense_id: int,
    tag_id: int
) -> None:
    """Remove a tag from an expense."""
    # Validate ownership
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
    
    tag = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.id == tag_id
        )
    ).first()
    
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )
    
    # Find and delete association
    assoc = session.exec(
        select(ExpenseTag).where(
            ExpenseTag.expense_id == expense_id,
            ExpenseTag.tag_id == tag_id
        )
    ).first()
    
    if not assoc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag is not associated with this expense"
        )
    
    session.delete(assoc)
    session.commit() 
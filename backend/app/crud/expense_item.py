from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import ExpenseItem, Expense, Product
from ..schemas import ExpenseItemCreate, ExpenseItemResponse, ExpenseItemUpdate

def get_expense_item(session: Session, user_id: int, item_id: int) -> ExpenseItem:
    """Get a specific expense item by ID for a user."""
    item = session.exec(
        select(ExpenseItem).where(
            ExpenseItem.user_id == user_id,
            ExpenseItem.id == item_id
        )
    ).first()
    
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense item not found"
        )
    return item

def get_expense_items(session: Session, user_id: int, expense_id: int) -> List[ExpenseItemResponse]:
    """Get all expense items for a specific expense."""
    items = session.exec(
        select(ExpenseItem).where(
            ExpenseItem.user_id == user_id,
            ExpenseItem.expense_id == expense_id
        )
    ).all()
    return [ExpenseItemResponse.model_validate(item) for item in items]

def validate_expense_item_data(
    session: Session,
    user_id: int,
    expense_id: int,
    product_id: int
) -> tuple[Expense, Product]:
    """Validate expense and product belong to user."""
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
    
    # Validate product
    product = session.exec(
        select(Product).where(
            Product.user_id == user_id,
            Product.id == product_id
        )
    ).first()
    
    if not product:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid product"
        )
    
    return expense, product

def create_expense_item(
    session: Session,
    user_id: int,
    item: ExpenseItemCreate
) -> ExpenseItemResponse:
    """Create a new expense item for a user."""
    # Validate references
    validate_expense_item_data(
        session,
        user_id,
        item.expense_id,
        item.product_id
    )
    
    # Check if product already exists in this expense
    existing = session.exec(
        select(ExpenseItem).where(
            ExpenseItem.expense_id == item.expense_id,
            ExpenseItem.product_id == item.product_id
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Product already exists in this expense"
        )
    
    db_item = ExpenseItem(
        user_id=user_id,
        **item.model_dump()
    )
    session.add(db_item)
    session.commit()
    session.refresh(db_item)
    return ExpenseItemResponse.model_validate(db_item)

def update_expense_item(
    session: Session,
    user_id: int,
    item_id: int,
    item_update: ExpenseItemUpdate
) -> ExpenseItemResponse:
    """Update an expense item."""
    db_item = get_expense_item(session, user_id, item_id)
    
    # If product is being updated, validate it
    if item_update.product_id:
        # Validate that the new product belongs to the user
        product = session.exec(
            select(Product).where(
                Product.user_id == user_id,
                Product.id == item_update.product_id
            )
        ).first()
        
        if not product:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid product"
            )
        
        # Check if the new product would create a duplicate
        existing = session.exec(
            select(ExpenseItem).where(
                ExpenseItem.expense_id == db_item.expense_id,
                ExpenseItem.product_id == item_update.product_id,
                ExpenseItem.id != item_id
            )
        ).first()
        
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Product already exists in this expense"
            )
    
    # Update fields
    update_data = item_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_item, key, value)
    
    session.add(db_item)
    session.commit()
    session.refresh(db_item)
    return ExpenseItemResponse.model_validate(db_item)

def delete_expense_item(session: Session, user_id: int, item_id: int) -> None:
    """Delete an expense item."""
    db_item = get_expense_item(session, user_id, item_id)
    session.delete(db_item)
    session.commit() 
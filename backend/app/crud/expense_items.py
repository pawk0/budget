from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlmodel import Session, select

from ..models import Expense, ExpenseItem, Product
from ..schemas import ExpenseItemCreate, ExpenseItemUpdate


def get_expense_item(session: Session, user_id: int, expense_id: int, item_id: int) -> ExpenseItem:
    """Get a specific expense item by ID for a user."""
    statement = select(ExpenseItem).where(
        ExpenseItem.user_id == user_id,
        ExpenseItem.id == item_id,
        ExpenseItem.expense_id == expense_id,
    )
    item = session.exec(statement).first()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense item not found"
        )
    return item


def get_expense_items(session: Session, user_id: int, expense_id: int) -> Sequence[ExpenseItem]:
    """Get all expense items for a specific expense."""
    statement = select(ExpenseItem).where(
        ExpenseItem.user_id == user_id,
        ExpenseItem.expense_id == expense_id
    )
    items = session.exec(statement).all()
    return items


def validate_expense_item_data(
        session: Session,
        user_id: int,
        expense_id: int,
        product_id: int
) -> tuple[Expense, Product]:
    """Validate expense and product belong to user."""

    # Validate expense
    statement_e = select(Expense).where(
        Expense.user_id == user_id,
        Expense.id == expense_id
    )
    expense = session.exec(statement_e).first()

    if not expense:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense"
        )

    # Validate product
    statement_p = select(Product).where(
        Product.user_id == user_id,
        Product.id == product_id
    )
    product = session.exec(statement_p).first()

    if not product:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid product"
        )

    return expense, product


def create_expense_item(
        session: Session,
        user_id: int,
        expense_id: int,
        item: ExpenseItemCreate
) -> ExpenseItem:
    """Create a new expense item for a user."""

    # Validate references
    validate_expense_item_data(
        session,
        user_id,
        expense_id,
        item.product_id
    )

    # Check if product already exists in this expense
    statement = select(ExpenseItem).where(
        ExpenseItem.expense_id == expense_id,
        ExpenseItem.product_id == item.product_id
    )
    existing = session.exec(statement).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Product already exists in this expense"
        )

    db_item = ExpenseItem(
        user_id=user_id,
        expense_id=expense_id,
        **item.model_dump()
    )
    session.add(db_item)
    return db_item


def update_expense_item(
        session: Session,
        user_id: int,
        expense_id: int,
        item_id: int,
        item_update: ExpenseItemUpdate
) -> ExpenseItem:
    """Update an expense item."""

    db_item = get_expense_item(session, user_id, expense_id, item_id)

    # If product is being updated, validate it
    if item_update.product_id:
        # Validate that the new product belongs to the user
        statement_p = select(Product).where(
            Product.user_id == user_id,
            Product.id == item_update.product_id
        )
        product = session.exec(statement_p).first()

        if not product:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid product"
            )

        # Check if the new product would create a duplicate
        statement_existing = select(ExpenseItem).where(
            ExpenseItem.expense_id == expense_id,
            ExpenseItem.product_id == item_update.product_id,
            ExpenseItem.id != item_id
        )
        existing = session.exec(statement_existing).first()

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
    return db_item


def delete_expense_item(session: Session, user_id: int, expense_id: int, item_id: int) -> None:
    """Delete an expense item."""
    db_item = get_expense_item(session, user_id, expense_id, item_id)
    session.delete(db_item)

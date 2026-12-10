from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError, NotFoundError
from ..models.expense import Expense, ExpenseItem
from ..models.product import Product
from ..schemas.expense import ExpenseItemCreate, ExpenseItemUpdate
from .common import apply_update, require_ref


def get_expense_item(session: Session, user_id: int, expense_id: int, item_id: int) -> ExpenseItem:
    """Get a specific expense item by ID for a user."""
    statement = select(ExpenseItem).where(
        ExpenseItem.user_id == user_id,
        ExpenseItem.id == item_id,
        ExpenseItem.expense_id == expense_id,
    )
    item = session.scalars(statement).first()

    if not item:
        raise NotFoundError("Expense item not found")
    return item


def get_expense_items(session: Session, user_id: int, expense_id: int) -> Sequence[ExpenseItem]:
    """Get all expense items for a specific expense."""
    statement = select(ExpenseItem).where(ExpenseItem.user_id == user_id, ExpenseItem.expense_id == expense_id)
    return session.scalars(statement).all()


def validate_expense_item_data(
    session: Session, user_id: int, expense_id: int, product_id: int
) -> tuple[Expense, Product]:
    """Validate expense and product belong to user."""
    expense = require_ref(session, Expense, user_id, expense_id, "expense")
    product = require_ref(session, Product, user_id, product_id, "product")
    return expense, product


def _ensure_product_not_in_expense(
    session: Session, expense_id: int, product_id: int, exclude_item_id: int | None = None
) -> None:
    statement = select(ExpenseItem.id).where(ExpenseItem.expense_id == expense_id, ExpenseItem.product_id == product_id)
    if exclude_item_id is not None:
        statement = statement.where(ExpenseItem.id != exclude_item_id)
    if session.scalars(statement.limit(1)).first() is not None:
        raise InvalidInputError("Product already exists in this expense")


def create_expense_item(session: Session, user_id: int, expense_id: int, item: ExpenseItemCreate) -> ExpenseItem:
    """Create a new expense item for a user."""
    validate_expense_item_data(session, user_id, expense_id, item.product_id)
    _ensure_product_not_in_expense(session, expense_id, item.product_id)

    db_item = ExpenseItem(user_id=user_id, expense_id=expense_id, **item.model_dump())
    session.add(db_item)
    return db_item


def update_expense_item(
    session: Session, user_id: int, expense_id: int, item_id: int, item_update: ExpenseItemUpdate
) -> ExpenseItem:
    """Update an expense item."""
    db_item = get_expense_item(session, user_id, expense_id, item_id)

    if item_update.product_id is not None:
        require_ref(session, Product, user_id, item_update.product_id, "product")
        _ensure_product_not_in_expense(session, expense_id, item_update.product_id, exclude_item_id=item_id)

    apply_update(db_item, item_update)
    return db_item


def delete_expense_item(session: Session, user_id: int, expense_id: int, item_id: int) -> None:
    """Delete an expense item."""
    db_item = get_expense_item(session, user_id, expense_id, item_id)
    session.delete(db_item)

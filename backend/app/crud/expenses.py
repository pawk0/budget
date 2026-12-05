from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from ..models import Currency, Expense, Liability, Shop
from ..schemas import ExpenseCreate, ExpenseUpdate


def get_expense(session: Session, user_id: int, expense_id: int) -> Expense:
    """Get a specific expense by ID for a user."""
    statement = select(Expense).where(Expense.user_id == user_id, Expense.id == expense_id)
    expense = session.scalars(statement).first()

    if not expense:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found")
    return expense


def get_expenses(session: Session, user_id: int) -> Sequence[Expense]:
    """Get all expenses for a user."""
    # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
    statement = (
        select(Expense)
        .where(Expense.user_id == user_id)
        .options(
            joinedload(Expense.user),
            joinedload(Expense.transaction_currency),
            selectinload(Expense.expense_payment_splits),
            selectinload(Expense.expense_items),
            selectinload(Expense.tags),
        )
    )
    expenses = session.scalars(statement).all()
    return expenses


def validate_expense_data(
    session: Session, user_id: int, shop_id: int, transaction_currency_id: int, liability_id: int | None = None
) -> tuple[Shop, Currency]:
    """Validate shop, currency and liability belong to user."""
    # Validate shop
    statement_s = select(Shop).where(Shop.user_id == user_id, Shop.id == shop_id)
    shop = session.scalars(statement_s).first()

    if not shop:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid shop")

    # Validate currency
    statement_c = select(Currency).where(Currency.user_id == user_id, Currency.id == transaction_currency_id)
    currency = session.scalars(statement_c).first()

    if not currency:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid currency")

    # Validate liability if provided
    if liability_id is not None:
        statement_l = select(Liability).where(Liability.user_id == user_id, Liability.id == liability_id)
        liability = session.scalars(statement_l).first()

        if not liability:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid liability")

    return shop, currency


def create_expense(session: Session, user_id: int, expense: ExpenseCreate) -> Expense:
    """Create a new expense for a user."""

    # Validate references
    validate_expense_data(session, user_id, expense.shop_id, expense.transaction_currency_id, expense.liability_id)

    db_expense = Expense(user_id=user_id, **expense.model_dump())
    session.add(db_expense)
    return db_expense


def update_expense(session: Session, user_id: int, expense_id: int, expense_update: ExpenseUpdate) -> Expense:
    """Update an expense."""
    db_expense = get_expense(session, user_id, expense_id)

    # If any of the references are being updated, validate them
    if (
        expense_update.shop_id is not None
        or expense_update.transaction_currency_id is not None
        or "liability_id" in expense_update.model_fields_set
    ):
        new_liability_id = (
            expense_update.liability_id
            if "liability_id" in expense_update.model_fields_set
            else db_expense.liability_id
        )

        validate_expense_data(
            session,
            user_id,
            expense_update.shop_id if expense_update.shop_id is not None else db_expense.shop_id,
            expense_update.transaction_currency_id
            if expense_update.transaction_currency_id is not None
            else db_expense.transaction_currency_id,
            new_liability_id,
        )

    # Update fields
    update_data = expense_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_expense, key, value)

    session.add(db_expense)
    return db_expense


def delete_expense(session: Session, user_id: int, expense_id: int) -> None:
    """Delete an expense.

    This will automatically delete:
    - All expense items
    - All expense payment splits
    - All expense tags (via cascade)
    """
    db_expense = get_expense(session, user_id, expense_id)
    session.delete(db_expense)

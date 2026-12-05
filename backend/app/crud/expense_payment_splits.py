from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlmodel import Session, select

from ..models import BankAccount, Expense, ExpensePaymentSplit
from ..schemas import ExpensePaymentSplitCreate, ExpensePaymentSplitUpdate


def get_expense_payment_split(session: Session, user_id: int, expense_id: int, split_id: int) -> ExpensePaymentSplit:
    """Get a specific expense payment split by ID for a user."""
    statement = select(ExpensePaymentSplit).where(
        ExpensePaymentSplit.user_id == user_id,
        ExpensePaymentSplit.expense_id == expense_id,
        ExpensePaymentSplit.id == split_id
    )
    split = session.exec(statement).first()

    if not split:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense payment split not found"
        )
    return split


def get_expense_payment_splits(session: Session, user_id: int, expense_id: int) -> Sequence[ExpensePaymentSplit]:
    """Get all payment splits for a specific expense."""
    statement = select(ExpensePaymentSplit).where(
        ExpensePaymentSplit.user_id == user_id,
        ExpensePaymentSplit.expense_id == expense_id
    )
    splits = session.exec(statement).all()
    return splits


def validate_expense_payment_split_data(
        session: Session,
        user_id: int,
        expense_id: int,
        bank_account_id: int,
        exclude_split_id: int = None
) -> tuple[Expense, BankAccount]:
    """Validate expense and bank account belong to user."""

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

    # Validate bank account
    statement_a = select(BankAccount).where(
        BankAccount.user_id == user_id,
        BankAccount.id == bank_account_id
    )
    bank_account = session.exec(statement_a).first()

    if not bank_account:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid bank account"
        )

    # Check if bank account already has a split for this expense
    statement = select(ExpensePaymentSplit).where(
        ExpensePaymentSplit.expense_id == expense_id,
        ExpensePaymentSplit.bank_account_id == bank_account_id
    )
    if exclude_split_id:
        statement = statement.where(ExpensePaymentSplit.id != exclude_split_id)

    existing = session.exec(statement).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bank account already has a payment split for this expense"
        )

    return expense, bank_account


def create_expense_payment_split(
        session: Session,
        user_id: int,
        expense_id: int,
        split: ExpensePaymentSplitCreate
) -> ExpensePaymentSplit:
    """Create a new expense payment split for a user."""

    # Validate references
    validate_expense_payment_split_data(
        session,
        user_id,
        expense_id,
        split.bank_account_id
    )

    db_split = ExpensePaymentSplit(
        user_id=user_id,
        expense_id=expense_id,
        **split.model_dump()
    )
    session.add(db_split)
    return db_split


def update_expense_payment_split(
        session: Session,
        user_id: int,
        expense_id: int,
        split_id: int,
        split_update: ExpensePaymentSplitUpdate
) -> ExpensePaymentSplit:
    """Update an expense payment split."""
    db_split = get_expense_payment_split(session, user_id, expense_id, split_id)

    update_data = split_update.model_dump(exclude_unset=True)

    # Validate references
    validate_expense_payment_split_data(
        session,
        user_id,
        expense_id,
        update_data.get("bank_account_id", db_split.bank_account_id),
        exclude_split_id=split_id
    )

    # Update fields
    for key, value in update_data.items():
        setattr(db_split, key, value)

    session.add(db_split)
    return db_split


def delete_expense_payment_split(session: Session, user_id: int, expense_id: int, split_id: int) -> None:
    """Delete an expense payment split."""
    db_split = get_expense_payment_split(session, user_id, expense_id, split_id)
    session.delete(db_split)

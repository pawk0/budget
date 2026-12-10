from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError, NotFoundError
from ..models.bank_account import BankAccount
from ..models.expense import Expense, ExpensePaymentSplit
from ..schemas.expense import ExpensePaymentSplitCreate, ExpensePaymentSplitUpdate
from .common import apply_update, require_amount_on_currency_change, require_ref, updated_value


def get_expense_payment_split(session: Session, user_id: int, expense_id: int, split_id: int) -> ExpensePaymentSplit:
    """Get a specific expense payment split by ID for a user."""
    statement = select(ExpensePaymentSplit).where(
        ExpensePaymentSplit.user_id == user_id,
        ExpensePaymentSplit.expense_id == expense_id,
        ExpensePaymentSplit.id == split_id,
    )
    split = session.scalars(statement).first()

    if not split:
        raise NotFoundError("Expense payment split not found")
    return split


def get_expense_payment_splits(session: Session, user_id: int, expense_id: int) -> Sequence[ExpensePaymentSplit]:
    """Get all payment splits for a specific expense."""
    statement = select(ExpensePaymentSplit).where(
        ExpensePaymentSplit.user_id == user_id, ExpensePaymentSplit.expense_id == expense_id
    )
    return session.scalars(statement).all()


def validate_expense_payment_split_data(
    session: Session, user_id: int, expense_id: int, bank_account_id: int, exclude_split_id: int | None = None
) -> tuple[Expense, BankAccount]:
    """Validate expense and bank account belong to user, and the account has no other split for this expense."""
    expense = require_ref(session, Expense, user_id, expense_id, "expense")
    bank_account = require_ref(session, BankAccount, user_id, bank_account_id, "bank account")

    statement = select(ExpensePaymentSplit.id).where(
        ExpensePaymentSplit.expense_id == expense_id, ExpensePaymentSplit.bank_account_id == bank_account_id
    )
    if exclude_split_id is not None:
        statement = statement.where(ExpensePaymentSplit.id != exclude_split_id)
    if session.scalars(statement.limit(1)).first() is not None:
        raise InvalidInputError("Bank account already has a payment split for this expense")

    return expense, bank_account


def create_expense_payment_split(
    session: Session, user_id: int, expense_id: int, split: ExpensePaymentSplitCreate
) -> ExpensePaymentSplit:
    """Create a new expense payment split for a user."""
    validate_expense_payment_split_data(session, user_id, expense_id, split.bank_account_id)

    db_split = ExpensePaymentSplit(user_id=user_id, expense_id=expense_id, **split.model_dump())
    session.add(db_split)
    return db_split


def update_expense_payment_split(
    session: Session, user_id: int, expense_id: int, split_id: int, split_update: ExpensePaymentSplitUpdate
) -> ExpensePaymentSplit:
    """Update an expense payment split."""
    db_split = get_expense_payment_split(session, user_id, expense_id, split_id)

    _, bank_account = validate_expense_payment_split_data(
        session,
        user_id,
        expense_id,
        updated_value(split_update, db_split, "bank_account_id"),
        exclude_split_id=split_id,
    )
    require_amount_on_currency_change(
        split_update,
        db_split.bank_account.currency_id,
        bank_account.currency_id,
        "amount_in_bank_account_currency",
        "the bank account",
    )

    apply_update(db_split, split_update)
    return db_split


def delete_expense_payment_split(session: Session, user_id: int, expense_id: int, split_id: int) -> None:
    """Delete an expense payment split."""
    db_split = get_expense_payment_split(session, user_id, expense_id, split_id)
    session.delete(db_split)

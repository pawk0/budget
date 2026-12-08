from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from ..exceptions import InvalidInputError
from ..models import Currency, Expense, ExpensePaymentSplit, Liability, Shop
from ..schemas import ExpenseCreate, ExpenseUpdate
from .common import apply_update, get_owned, has_related, is_updating, require_ref, updated_value


def get_expense(session: Session, user_id: int, expense_id: int) -> Expense:
    """Get a specific expense by ID for a user."""
    return get_owned(session, Expense, user_id, expense_id, "Expense not found")


def get_expenses(session: Session, user_id: int) -> Sequence[Expense]:
    """Get all expenses for a user."""
    # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
    statement = (
        select(Expense)
        .where(Expense.user_id == user_id)
        .options(
            joinedload(Expense.user),
            joinedload(Expense.transaction_currency),
            selectinload(Expense.expense_payment_splits).joinedload(ExpensePaymentSplit.bank_account),
            selectinload(Expense.expense_items),
            selectinload(Expense.tags),
        )
    )
    return session.scalars(statement).all()


def validate_expense_data(
    session: Session, user_id: int, shop_id: int, transaction_currency_id: int, liability_id: int | None = None
) -> tuple[Shop, Currency]:
    """Validate shop, currency and liability belong to user, and that the expense is in the liability's currency."""
    shop = require_ref(session, Shop, user_id, shop_id, "shop")
    currency = require_ref(session, Currency, user_id, transaction_currency_id, "currency")
    if liability_id is not None:
        liability = require_ref(session, Liability, user_id, liability_id, "liability")
        # The liability's totals add the amounts of its expenses as they are, so they must share its currency.
        if liability.transaction_currency_id != transaction_currency_id:
            raise InvalidInputError("Expense currency must match the liability's currency")
    return shop, currency


def create_expense(session: Session, user_id: int, expense: ExpenseCreate) -> Expense:
    """Create a new expense for a user."""
    validate_expense_data(session, user_id, expense.shop_id, expense.transaction_currency_id, expense.liability_id)

    db_expense = Expense(user_id=user_id, **expense.model_dump())
    session.add(db_expense)
    return db_expense


def update_expense(session: Session, user_id: int, expense_id: int, expense_update: ExpenseUpdate) -> Expense:
    """Update an expense."""
    db_expense = get_expense(session, user_id, expense_id)

    if is_updating(expense_update, "shop_id", "transaction_currency_id", "liability_id"):
        validate_expense_data(
            session,
            user_id,
            updated_value(expense_update, db_expense, "shop_id"),
            updated_value(expense_update, db_expense, "transaction_currency_id"),
            updated_value(expense_update, db_expense, "liability_id"),
        )

    # Items and payment splits store amounts in the expense's currency; changing it would silently reinterpret them.
    new_currency_id = updated_value(expense_update, db_expense, "transaction_currency_id")
    if new_currency_id != db_expense.transaction_currency_id and (
        has_related(session, Expense.expense_items, db_expense.id)
        or has_related(session, Expense.expense_payment_splits, db_expense.id)
    ):
        raise InvalidInputError("Cannot change the currency of an expense that has items or payment splits")

    apply_update(db_expense, expense_update)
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

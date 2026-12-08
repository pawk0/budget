from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from ..exceptions import InvalidInputError
from ..models import BankAccount, Currency, Income, IncomeCategory, Liability
from ..schemas import IncomeCreate, IncomeUpdate
from .common import (
    apply_update,
    get_owned,
    is_updating,
    require_amount_on_currency_change,
    require_ref,
    updated_value,
)


def get_income(session: Session, user_id: int, income_id: int) -> Income:
    """Get a specific income by ID for a user."""
    return get_owned(session, Income, user_id, income_id, "Income not found")


def get_incomes(session: Session, user_id: int) -> Sequence[Income]:
    """Get all incomes for a user."""
    # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
    statement = (
        select(Income)
        .where(Income.user_id == user_id)
        .options(
            joinedload(Income.user),
            joinedload(Income.bank_account),
            joinedload(Income.transaction_currency),
            selectinload(Income.tags),
        )
    )
    return session.scalars(statement).all()


def validate_income_data(
    session: Session,
    user_id: int,
    bank_account_id: int,
    income_category_id: int,
    transaction_currency_id: int,
    liability_id: int | None = None,
) -> tuple[BankAccount, IncomeCategory, Currency]:
    """Validate bank account, income category, currency and liability belong to user.

    The income must be in the liability's currency: the liability's totals add its incomes' amounts as they are.
    """
    bank_account = require_ref(session, BankAccount, user_id, bank_account_id, "bank account")
    income_category = require_ref(session, IncomeCategory, user_id, income_category_id, "income category")
    currency = require_ref(session, Currency, user_id, transaction_currency_id, "currency")
    if liability_id is not None:
        liability = require_ref(session, Liability, user_id, liability_id, "liability")
        if liability.transaction_currency_id != transaction_currency_id:
            raise InvalidInputError("Income currency must match the liability's currency")
    return bank_account, income_category, currency


def create_income(session: Session, user_id: int, income: IncomeCreate) -> Income:
    """Create a new income for a user."""
    validate_income_data(
        session,
        user_id,
        income.bank_account_id,
        income.income_category_id,
        income.transaction_currency_id,
        income.liability_id,
    )

    db_income = Income(user_id=user_id, **income.model_dump())
    session.add(db_income)
    return db_income


def update_income(session: Session, user_id: int, income_id: int, income_update: IncomeUpdate) -> Income:
    """Update an income."""
    db_income = get_income(session, user_id, income_id)

    if is_updating(income_update, "bank_account_id", "income_category_id", "transaction_currency_id", "liability_id"):
        bank_account, _, currency = validate_income_data(
            session,
            user_id,
            updated_value(income_update, db_income, "bank_account_id"),
            updated_value(income_update, db_income, "income_category_id"),
            updated_value(income_update, db_income, "transaction_currency_id"),
            updated_value(income_update, db_income, "liability_id"),
        )
        require_amount_on_currency_change(
            income_update,
            db_income.transaction_currency_id,
            currency.id,
            "amount_in_transaction_currency",
            "the transaction currency",
        )
        require_amount_on_currency_change(
            income_update,
            db_income.bank_account.currency_id,
            bank_account.currency_id,
            "amount_in_bank_account_currency",
            "the bank account",
        )

    apply_update(db_income, income_update)
    return db_income


def delete_income(session: Session, user_id: int, income_id: int) -> None:
    """Delete an income.

    This will automatically delete all associated income tags via cascade.
    """
    db_income = get_income(session, user_id, income_id)
    session.delete(db_income)

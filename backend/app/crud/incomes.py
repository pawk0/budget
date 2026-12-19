from sqlalchemy.orm import Session, joinedload, selectinload

from ..models.bank_account import BankAccount
from ..models.currency import Currency
from ..models.income import Income, IncomeCategory
from ..schemas.income import IncomeCreate, IncomeListQuery, IncomePage, IncomeUpdate
from .common import (
    apply_update,
    category_subtree_ids,
    get_owned,
    is_updating,
    list_transactions,
    require_amount_on_currency_change,
    require_ref,
    updated_value,
)
from .tag_associations import owned_tags


def get_income(session: Session, user_id: int, income_id: int) -> Income:
    """Get a specific income by ID for a user."""
    return get_owned(session, Income, user_id, income_id, "Income not found")


def get_incomes(session: Session, user_id: int, query: IncomeListQuery) -> IncomePage:
    """A page of the user's incomes that match `query`."""
    criteria = []
    if query.bank_account_id is not None:
        criteria.append(Income.bank_account_id == query.bank_account_id)
    if query.income_category_id is not None:
        category_ids = category_subtree_ids(session, IncomeCategory, user_id, query.income_category_id)
        criteria.append(Income.income_category_id.in_(category_ids))
    return list_transactions(
        session,
        Income,
        IncomePage,
        user_id,
        Income.income_date,
        query,
        criteria,
        # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
        options=(
            joinedload(Income.user),
            joinedload(Income.bank_account),
            joinedload(Income.transaction_currency),
            selectinload(Income.tags),
        ),
    )


def validate_income_data(
    session: Session,
    user_id: int,
    bank_account_id: int,
    income_category_id: int,
    transaction_currency_id: int,
) -> tuple[BankAccount, IncomeCategory, Currency]:
    """Validate bank account, income category and currency belong to user."""
    bank_account = require_ref(session, BankAccount, user_id, bank_account_id, "bank account")
    income_category = require_ref(session, IncomeCategory, user_id, income_category_id, "income category")
    currency = require_ref(session, Currency, user_id, transaction_currency_id, "currency")
    return bank_account, income_category, currency


def create_income(session: Session, user_id: int, income: IncomeCreate) -> Income:
    """Add a new income with its tags, for the caller to commit together; checks every reference first."""
    validate_income_data(
        session,
        user_id,
        income.bank_account_id,
        income.income_category_id,
        income.transaction_currency_id,
    )

    tags = owned_tags(session, user_id, income.tag_ids)

    db_income = Income(user_id=user_id, **income.model_dump(exclude={"tag_ids"}), tags=tags)
    session.add(db_income)
    return db_income


def update_income(session: Session, user_id: int, income_id: int, income_update: IncomeUpdate) -> Income:
    """Update an income, replacing its tags if the update sends `tag_ids`; checks every reference first."""
    db_income = get_income(session, user_id, income_id)

    if is_updating(income_update, "bank_account_id", "income_category_id", "transaction_currency_id"):
        bank_account, _, currency = validate_income_data(
            session,
            user_id,
            updated_value(income_update, db_income, "bank_account_id"),
            updated_value(income_update, db_income, "income_category_id"),
            updated_value(income_update, db_income, "transaction_currency_id"),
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

    if income_update.tag_ids is not None:
        db_income.tags = owned_tags(session, user_id, income_update.tag_ids)
    apply_update(db_income, income_update.model_dump(exclude_unset=True, exclude={"tag_ids"}))
    return db_income


def delete_income(session: Session, user_id: int, income_id: int) -> None:
    """Delete an income.

    This will automatically delete all associated income tags via cascade.
    """
    db_income = get_income(session, user_id, income_id)
    session.delete(db_income)

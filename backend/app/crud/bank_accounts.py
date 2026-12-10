from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, undefer

from ..enums import AccountKind
from ..exceptions import InvalidInputError
from ..models.bank_account import AccountGroup, BankAccount
from ..models.currency import Currency
from ..schemas.bank_account import BankAccountCreate, BankAccountUpdate
from .common import apply_update, ensure_unique, get_owned, has_related, is_updating, require_ref, updated_value

DUPLICATE_NAME = "Bank account with this name already exists"


def get_bank_account(session: Session, user_id: int, account_id: int) -> BankAccount:
    """Get a specific bank account by ID for a user."""
    return get_owned(session, BankAccount, user_id, account_id, "Bank account not found", undefer(BankAccount.balance))


def get_bank_accounts(session: Session, user_id: int) -> Sequence[BankAccount]:
    """Get all bank accounts for a user; balances are computed in the same query."""
    statement = (
        select(BankAccount)
        .where(BankAccount.user_id == user_id)
        .options(
            joinedload(BankAccount.user),
            joinedload(BankAccount.currency),
            undefer(BankAccount.balance),
        )
    )
    return session.scalars(statement).all()


def validate_account_data(session: Session, user_id: int, bank_account_group_id: int, currency_id: int) -> None:
    """Validate account group and currency belong to user."""
    require_ref(session, AccountGroup, user_id, bank_account_group_id, "account group")
    require_ref(session, Currency, user_id, currency_id, "currency")


def create_bank_account(session: Session, user_id: int, account: BankAccountCreate) -> BankAccount:
    """Create a new bank account for a user."""
    validate_account_data(session, user_id, account.bank_account_group_id, account.currency_id)
    ensure_unique(session, BankAccount, user_id, DUPLICATE_NAME, name=account.name)

    db_account = BankAccount(user_id=user_id, **account.model_dump())
    session.add(db_account)
    return db_account


def update_bank_account(
    session: Session, user_id: int, account_id: int, account_update: BankAccountUpdate
) -> BankAccount:
    """Update a bank account."""
    db_account = get_bank_account(session, user_id, account_id)

    if is_updating(account_update, "bank_account_group_id", "currency_id"):
        validate_account_data(
            session,
            user_id,
            updated_value(account_update, db_account, "bank_account_group_id"),
            updated_value(account_update, db_account, "currency_id"),
        )

    if account_update.name is not None:
        ensure_unique(session, BankAccount, user_id, DUPLICATE_NAME, exclude_id=account_id, name=account_update.name)

    if updated_value(account_update, db_account, "kind") != AccountKind.LOAN and db_account.liability is not None:
        raise InvalidInputError("Cannot change the kind of a loan account that has a liability")

    # The account's transactions store amounts in its currency; changing it would silently reinterpret its balance.
    if updated_value(account_update, db_account, "currency_id") != db_account.currency_id and _has_transactions(
        session, db_account.id
    ):
        raise InvalidInputError("Cannot change the currency of a bank account that has transactions")

    apply_update(db_account, account_update)
    return db_account


def _has_transactions(session: Session, account_id: int) -> bool:
    return (
        has_related(session, BankAccount.incomes, account_id)
        or has_related(session, BankAccount.transfers_from, account_id)
        or has_related(session, BankAccount.transfers_to, account_id)
        or has_related(session, BankAccount.expense_payment_splits, account_id)
    )


def delete_bank_account(session: Session, user_id: int, account_id: int) -> None:
    """Delete a bank account."""
    db_account = get_bank_account(session, user_id, account_id)

    if has_related(session, BankAccount.incomes, db_account.id):
        raise InvalidInputError("Cannot delete bank account that has income transactions")

    if has_related(session, BankAccount.transfers_from, db_account.id) or has_related(
        session, BankAccount.transfers_to, db_account.id
    ):
        raise InvalidInputError("Cannot delete bank account that has transfer transactions")

    if has_related(session, BankAccount.expense_payment_splits, db_account.id):
        raise InvalidInputError("Cannot delete bank account that has expense transactions")

    if db_account.liability is not None:
        raise InvalidInputError("Cannot delete bank account that has a liability")

    session.delete(db_account)

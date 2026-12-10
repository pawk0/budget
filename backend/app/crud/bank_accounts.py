from collections.abc import Sequence
from typing import Any

from sqlalchemy import (
    ColumnElement,
    Integer,
    Numeric,
    Select,
    String,
    asc,
    cast,
    desc,
    func,
    literal,
    null,
    select,
    type_coerce,
    union_all,
)
from sqlalchemy.orm import InstrumentedAttribute, Session, joinedload, undefer

from ..enums import AccountKind, HistoryEntryKind, SortOrder
from ..exceptions import InvalidInputError
from ..models.bank_account import AccountGroup, BankAccount
from ..models.currency import Currency
from ..models.expense import Expense, ExpensePaymentSplit
from ..models.income import Income
from ..models.transfer import Transfer
from ..schemas.bank_account import AccountHistoryPage, AccountHistoryQuery, BankAccountCreate, BankAccountUpdate
from .common import (
    apply_update,
    date_criteria,
    ensure_unique,
    get_owned,
    has_related,
    is_updating,
    require_ref,
    updated_value,
)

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


type SQLColumn = ColumnElement[Any] | InstrumentedAttribute[Any]


def history_entry(
    kind: HistoryEntryKind,
    entry_id: SQLColumn,
    date: SQLColumn,
    amount: SQLColumn,
    note: SQLColumn,
    *,
    category: SQLColumn | None = None,
    shop: SQLColumn | None = None,
    other: SQLColumn | None = None,
) -> Select[*tuple[Any, ...]]:
    """A SELECT of one kind of account history entry, with the columns every kind shares in the same order."""

    def reference(column: SQLColumn | None) -> ColumnElement[int | None]:
        return cast(column if column is not None else null(), Integer)

    return select(
        literal(kind.value, String).label("kind"),
        entry_id.label("id"),
        date.label("date"),
        type_coerce(amount, Numeric(15, 2)).label("amount"),
        note.label("note"),
        reference(category).label("income_category_id"),
        reference(shop).label("shop_id"),
        reference(other).label("other_account_id"),
    )


def get_account_history(
    session: Session, user_id: int, account_id: int, query: AccountHistoryQuery
) -> AccountHistoryPage:
    """A page of the account's incomes, expense payments and transfers both ways, each with the balance after it.

    The four kinds of entry are put together in SQL, and a running sum over all of them, oldest first, gives each
    balance before the date range and the page pick the entries to return.
    """
    get_owned(session, BankAccount, user_id, account_id, "Bank account not found")  # only to check it is the user's

    entries = union_all(
        history_entry(
            HistoryEntryKind.INCOME,
            Income.id,
            Income.income_date,
            Income.amount_in_bank_account_currency,
            Income.note,
            category=Income.income_category_id,
        ).where(Income.bank_account_id == account_id),
        history_entry(
            HistoryEntryKind.EXPENSE,
            Expense.id,
            Expense.expense_date,
            -ExpensePaymentSplit.amount_in_bank_account_currency,
            Expense.note,
            shop=Expense.shop_id,
        )
        .join(Expense, ExpensePaymentSplit.expense_id == Expense.id)
        .where(ExpensePaymentSplit.bank_account_id == account_id),
        history_entry(
            HistoryEntryKind.TRANSFER_OUT,
            Transfer.id,
            Transfer.transfer_date,
            -Transfer.amount_in_source_currency,
            Transfer.note,
            other=Transfer.to_account_id,
        ).where(Transfer.from_account_id == account_id),
        history_entry(
            HistoryEntryKind.TRANSFER_IN,
            Transfer.id,
            Transfer.transfer_date,
            Transfer.amount_in_destination_currency,
            Transfer.note,
            other=Transfer.from_account_id,
        ).where(Transfer.to_account_id == account_id),
    ).subquery()

    # (date, kind, id) is unique: an expense pays from an account once, and a transfer has it on one side only.
    oldest_first = (entries.c.date, entries.c.kind, entries.c.id)
    balance = func.sum(entries.c.amount).over(order_by=oldest_first, rows=(None, 0))
    ledger = select(entries, type_coerce(balance, Numeric(15, 2)).label("balance")).subquery()

    where = date_criteria(ledger.c.date, query)
    total = session.scalar(select(func.count()).select_from(ledger).where(*where)) or 0
    direction = asc if query.order is SortOrder.ASC else desc
    rows = session.execute(
        select(ledger)
        .where(*where)
        .order_by(*(direction(column) for column in (ledger.c.date, ledger.c.kind, ledger.c.id)))
        .limit(query.limit)
        .offset(query.offset)
    ).all()
    return AccountHistoryPage.model_validate(
        {"items": rows, "total": total, "limit": query.limit, "offset": query.offset}, from_attributes=True
    )

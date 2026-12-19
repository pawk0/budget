"""Stored amounts stay in the currency they were entered in.

An edit that moves an amount into another currency (an account's, an expense's, a transaction's account) is refused
unless the client also sends the amount in the new currency.
"""

from collections.abc import Callable
from datetime import UTC, datetime
from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from backend.app.crud.bank_accounts import update_bank_account
from backend.app.crud.expense_payment_splits import update_expense_payment_split
from backend.app.crud.expenses import update_expense
from backend.app.crud.incomes import update_income
from backend.app.crud.transfers import update_transfer
from backend.app.exceptions import InvalidInputError
from backend.app.models.currency import Currency
from backend.app.models.user import User
from backend.app.schemas.bank_account import BankAccountUpdate
from backend.app.schemas.expense import ExpensePaymentSplitUpdate, ExpenseUpdate
from backend.app.schemas.income import IncomeUpdate
from backend.app.schemas.transfer import TransferUpdate
from backend.tests.conftest import Factory

NOW = datetime(2026, 1, 1, tzinfo=UTC)


def assert_refused(action: Callable[[], object], message: str) -> None:
    with pytest.raises(InvalidInputError) as exc:
        action()
    assert message in exc.value.detail


@pytest.fixture
def eur(make: Factory) -> Currency:
    return make.currency("EUR")


# Bank accounts and expenses


def test_bank_account_with_transactions_cannot_change_currency(
    session: Session, test_user: User, make: Factory, eur: Currency
):
    account = make.account()
    make.income(account)
    update = BankAccountUpdate(currency_id=eur.id)
    assert_refused(lambda: update_bank_account(session, test_user.id, account.id, update), "has transactions")


def test_bank_account_without_transactions_can_change_currency(
    session: Session, test_user: User, make: Factory, eur: Currency
):
    account = make.account()
    assert (
        update_bank_account(session, test_user.id, account.id, BankAccountUpdate(currency_id=eur.id)).currency_id
        == eur.id
    )


@pytest.mark.parametrize("child", ["item", "split"])
def test_expense_with_items_or_splits_cannot_change_currency_alone(
    session: Session, test_user: User, make: Factory, eur: Currency, child: str
) -> None:
    expense = make.expense()
    if child == "item":
        make.expense_item(expense)
    else:
        make.payment_split(expense)
    # Replacing the other list does not help: the one the expense has would stay in the old currency.
    other: dict[str, list[object]] = {"payment_splits": []} if child == "item" else {"items": []}
    for update in (
        ExpenseUpdate(transaction_currency_id=eur.id),
        ExpenseUpdate.model_validate({"transaction_currency_id": eur.id, **other}),
    ):
        assert_refused(
            lambda update=update: update_expense(session, test_user.id, expense.id, update),
            "without replacing its items and payment splits",
        )


def test_expense_changes_currency_with_new_items_and_splits(
    session: Session, test_user: User, make: Factory, eur: Currency
) -> None:
    expense = make.expense()
    make.expense_item(expense)
    make.payment_split(expense)
    update = ExpenseUpdate(transaction_currency_id=eur.id, items=[], payment_splits=[])
    expense = update_expense(session, test_user.id, expense.id, update)
    assert (expense.transaction_currency_id, expense.expense_items, expense.expense_payment_splits) == (eur.id, [], [])


def test_empty_expense_can_change_currency(session: Session, test_user: User, make: Factory, eur: Currency):
    expense = make.expense()
    update = ExpenseUpdate(transaction_currency_id=eur.id)
    assert update_expense(session, test_user.id, expense.id, update).transaction_currency_id == eur.id


# Moving a transaction to an account in another currency


def test_income_moved_to_other_currency_account_needs_new_amount(
    session: Session, test_user: User, make: Factory, eur: Currency
):
    income = make.income()
    eur_account = make.account(currency=eur)
    update = IncomeUpdate(bank_account_id=eur_account.id)
    assert_refused(
        lambda: update_income(session, test_user.id, income.id, update),
        "requires a new amount_in_bank_account_currency",
    )

    update = IncomeUpdate(bank_account_id=eur_account.id, amount_in_bank_account_currency=Decimal("2.50"))
    income = update_income(session, test_user.id, income.id, update)
    assert (income.bank_account_id, income.amount_in_bank_account_currency) == (eur_account.id, Decimal("2.50"))


def test_income_moved_to_same_currency_account_keeps_amount(session: Session, test_user: User, make: Factory):
    income = make.income()
    other = make.account()
    assert (
        update_income(session, test_user.id, income.id, IncomeUpdate(bank_account_id=other.id)).bank_account_id
        == other.id
    )


def test_income_currency_change_needs_new_amount(session: Session, test_user: User, make: Factory, eur: Currency):
    income = make.income()
    update = IncomeUpdate(transaction_currency_id=eur.id)
    assert_refused(
        lambda: update_income(session, test_user.id, income.id, update), "requires a new amount_in_transaction_currency"
    )


@pytest.mark.parametrize(
    ("side", "amount_field"),
    [("from_account_id", "amount_in_source_currency"), ("to_account_id", "amount_in_destination_currency")],
)
def test_transfer_moved_to_other_currency_account_needs_new_amount(
    session: Session, test_user: User, make: Factory, eur: Currency, side: str, amount_field: str
):
    transfer = make.transfer()
    eur_account = make.account(currency=eur)
    update = TransferUpdate.model_validate({side: eur_account.id})
    assert_refused(
        lambda: update_transfer(session, test_user.id, transfer.id, update), f"requires a new {amount_field}"
    )

    update = TransferUpdate.model_validate({side: eur_account.id, amount_field: "0.25"})
    assert getattr(update_transfer(session, test_user.id, transfer.id, update), amount_field) == Decimal("0.25")


def test_split_moved_to_other_currency_account_needs_new_amount(
    session: Session, test_user: User, make: Factory, eur: Currency
):
    split = make.payment_split()
    eur_account = make.account(currency=eur)
    update = ExpensePaymentSplitUpdate(bank_account_id=eur_account.id)
    assert_refused(
        lambda: update_expense_payment_split(session, test_user.id, split.expense_id, split.id, update),
        "requires a new amount_in_bank_account_currency",
    )

"""Stored amounts stay in the currency they were entered in.

A liability's totals add its expenses' and incomes' amounts as they are, so those must share its currency. And an edit
that moves an amount into another currency (an account's, an expense's, a transaction's account) is refused unless
the client also sends the amount in the new currency.
"""

from datetime import UTC, datetime
from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from backend.app.crud.bank_accounts import update_bank_account
from backend.app.crud.expense_payment_splits import update_expense_payment_split
from backend.app.crud.expenses import create_expense, update_expense
from backend.app.crud.incomes import create_income, update_income
from backend.app.crud.liabilities import update_liability
from backend.app.crud.transfers import update_transfer
from backend.app.exceptions import InvalidInputError
from backend.app.models import Currency, Liability, User
from backend.app.schemas import (
    BankAccountUpdate,
    ExpenseCreate,
    ExpensePaymentSplitUpdate,
    ExpenseUpdate,
    IncomeCreate,
    IncomeUpdate,
    LiabilityUpdate,
    TransferUpdate,
)
from backend.tests.conftest import Factory

NOW = datetime(2026, 1, 1, tzinfo=UTC)


def assert_refused(action, message: str) -> None:
    with pytest.raises(InvalidInputError) as exc:
        action()
    assert message in exc.value.detail


@pytest.fixture
def eur(make: Factory) -> Currency:
    return make.currency("EUR")


@pytest.fixture
def eur_liability(make: Factory, test_user: User, eur: Currency) -> Liability:
    return make.add(
        Liability(
            user_id=test_user.id,
            liability_category_id=make.liability_category().id,
            transaction_currency_id=eur.id,
            name="EUR loan",
            principal_amount=Decimal("100.00"),
        )
    )


# Liabilities


def test_expense_in_other_currency_cannot_be_linked_to_liability(
    session: Session, test_user: User, make: Factory, eur_liability: Liability
):
    assert test_user.base_currency_id is not None
    expense = ExpenseCreate(
        shop_id=make.shop().id,
        transaction_currency_id=test_user.base_currency_id,
        liability_id=eur_liability.id,
        expense_date=NOW,
    )
    assert_refused(lambda: create_expense(session, test_user.id, expense), "must match the liability's currency")


def test_expense_in_liability_currency_can_be_linked(
    session: Session, test_user: User, make: Factory, eur: Currency, eur_liability: Liability
):
    expense = ExpenseCreate(
        shop_id=make.shop().id, transaction_currency_id=eur.id, liability_id=eur_liability.id, expense_date=NOW
    )
    assert create_expense(session, test_user.id, expense).liability_id == eur_liability.id


def test_linking_existing_expense_checks_liability_currency(
    session: Session, test_user: User, make: Factory, eur_liability: Liability
):
    expense = make.expense()  # in the base currency
    update = ExpenseUpdate.model_validate({"liability_id": eur_liability.id})
    assert_refused(
        lambda: update_expense(session, test_user.id, expense.id, update), "must match the liability's currency"
    )


def test_linked_expense_cannot_leave_liability_currency(
    session: Session, test_user: User, make: Factory, eur: Currency, eur_liability: Liability
):
    expense = make.expense(currency=eur, liability=eur_liability)
    assert test_user.base_currency_id is not None
    update = ExpenseUpdate.model_validate({"transaction_currency_id": test_user.base_currency_id})
    assert_refused(
        lambda: update_expense(session, test_user.id, expense.id, update), "must match the liability's currency"
    )


def test_income_in_other_currency_cannot_be_linked_to_liability(
    session: Session, test_user: User, make: Factory, eur_liability: Liability
):
    assert test_user.base_currency_id is not None
    income = IncomeCreate(
        bank_account_id=make.account().id,
        income_category_id=make.income_category().id,
        transaction_currency_id=test_user.base_currency_id,
        liability_id=eur_liability.id,
        amount_in_transaction_currency=Decimal("400.00"),
        amount_in_bank_account_currency=Decimal("400.00"),
        income_date=NOW,
    )
    assert_refused(lambda: create_income(session, test_user.id, income), "must match the liability's currency")


@pytest.mark.parametrize("linked", ["expense", "income"])
def test_liability_with_links_cannot_change_currency(
    session: Session, test_user: User, make: Factory, eur: Currency, eur_liability: Liability, linked: str
):
    if linked == "expense":
        make.expense(currency=eur, liability=eur_liability)
    else:
        make.income(currency=eur, liability=eur_liability)
    assert test_user.base_currency_id is not None
    update = LiabilityUpdate.model_validate({"transaction_currency_id": test_user.base_currency_id})
    assert_refused(
        lambda: update_liability(session, test_user.id, eur_liability.id, update), "has linked expenses or incomes"
    )


def test_unlinked_liability_can_change_currency(session: Session, test_user: User, eur_liability: Liability):
    assert test_user.base_currency_id is not None
    update = LiabilityUpdate.model_validate({"transaction_currency_id": test_user.base_currency_id})
    liability = update_liability(session, test_user.id, eur_liability.id, update)
    assert liability.transaction_currency_id == test_user.base_currency_id


# Bank accounts and expenses


def test_bank_account_with_transactions_cannot_change_currency(
    session: Session, test_user: User, make: Factory, eur: Currency
):
    account = make.account()
    make.income(account)
    update = BankAccountUpdate.model_validate({"currency_id": eur.id})
    assert_refused(lambda: update_bank_account(session, test_user.id, account.id, update), "has transactions")


def test_bank_account_without_transactions_can_change_currency(
    session: Session, test_user: User, make: Factory, eur: Currency
):
    account = make.account()
    assert (
        update_bank_account(
            session, test_user.id, account.id, BankAccountUpdate.model_validate({"currency_id": eur.id})
        ).currency_id
        == eur.id
    )


@pytest.mark.parametrize("child", ["item", "split"])
def test_expense_with_items_or_splits_cannot_change_currency(
    session: Session, test_user: User, make: Factory, eur: Currency, child: str
):
    expense = make.expense()
    if child == "item":
        make.expense_item(expense)
    else:
        make.payment_split(expense)
    update = ExpenseUpdate.model_validate({"transaction_currency_id": eur.id})
    assert_refused(lambda: update_expense(session, test_user.id, expense.id, update), "has items or payment splits")


def test_empty_expense_can_change_currency(session: Session, test_user: User, make: Factory, eur: Currency):
    expense = make.expense()
    update = ExpenseUpdate.model_validate({"transaction_currency_id": eur.id})
    assert update_expense(session, test_user.id, expense.id, update).transaction_currency_id == eur.id


# Moving a transaction to an account in another currency


def test_income_moved_to_other_currency_account_needs_new_amount(
    session: Session, test_user: User, make: Factory, eur: Currency
):
    income = make.income()
    eur_account = make.account(currency=eur)
    update = IncomeUpdate.model_validate({"bank_account_id": eur_account.id})
    assert_refused(
        lambda: update_income(session, test_user.id, income.id, update),
        "requires a new amount_in_bank_account_currency",
    )

    update = IncomeUpdate.model_validate(
        {"bank_account_id": eur_account.id, "amount_in_bank_account_currency": Decimal("2.50")}
    )
    income = update_income(session, test_user.id, income.id, update)
    assert (income.bank_account_id, income.amount_in_bank_account_currency) == (eur_account.id, Decimal("2.50"))


def test_income_moved_to_same_currency_account_keeps_amount(session: Session, test_user: User, make: Factory):
    income = make.income()
    other = make.account()
    assert (
        update_income(
            session, test_user.id, income.id, IncomeUpdate.model_validate({"bank_account_id": other.id})
        ).bank_account_id
        == other.id
    )


def test_income_currency_change_needs_new_amount(session: Session, test_user: User, make: Factory, eur: Currency):
    income = make.income()
    update = IncomeUpdate.model_validate({"transaction_currency_id": eur.id})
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
    update = ExpensePaymentSplitUpdate.model_validate({"bank_account_id": eur_account.id})
    assert_refused(
        lambda: update_expense_payment_split(session, test_user.id, split.expense_id, split.id, update),
        "requires a new amount_in_bank_account_currency",
    )

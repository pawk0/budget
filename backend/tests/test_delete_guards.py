"""Deleting (or re-coding) an object that other records still point at is refused.

One test per guard, each with exactly one kind of related row, so every EXISTS check is exercised on its own.
"""

from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from backend.app.crud.account_groups import delete_account_group
from backend.app.crud.bank_accounts import delete_bank_account
from backend.app.crud.currencies import delete_currency, update_currency
from backend.app.crud.income_categories import delete_income_category
from backend.app.crud.liability_categories import delete_liability_category
from backend.app.crud.product_categories import delete_product_category
from backend.app.crud.products import delete_product
from backend.app.crud.shops import delete_shop
from backend.app.exceptions import InvalidInputError
from backend.app.models import ExpenseItem, ExpensePaymentSplit, Liability, LiabilityCategory, Transfer, User
from backend.app.schemas import CurrencyUpdate
from backend.tests.conftest import Factory


def assert_refused(action, message: str) -> None:
    with pytest.raises(InvalidInputError) as exc:
        action()
    assert message in exc.value.detail


def test_account_group_with_accounts(session: Session, test_user: User, make: Factory):
    group = make.group()
    make.account(group=group)
    assert_refused(lambda: delete_account_group(session, test_user.id, group.id), "has bank accounts")


def test_bank_account_with_income(session: Session, test_user: User, make: Factory):
    account = make.account()
    make.income(account)
    assert_refused(lambda: delete_bank_account(session, test_user.id, account.id), "has income transactions")


@pytest.mark.parametrize("side", ["from", "to"])
def test_bank_account_with_transfer(session: Session, test_user: User, make: Factory, side: str):
    account, other = make.account("A"), make.account("B")
    source, destination = (account, other) if side == "from" else (other, account)
    make.add(
        Transfer(
            user_id=test_user.id,
            from_account_id=source.id,
            to_account_id=destination.id,
            amount_in_source_currency=Decimal("1.00"),
            amount_in_destination_currency=Decimal("1.00"),
        )
    )
    assert_refused(lambda: delete_bank_account(session, test_user.id, account.id), "has transfer transactions")


def test_bank_account_with_expense_split(session: Session, test_user: User, make: Factory):
    account = make.account()
    make.add(
        ExpensePaymentSplit(
            user_id=test_user.id,
            expense_id=make.expense().id,
            bank_account_id=account.id,
            amount_in_transaction_currency=Decimal("1.00"),
            amount_in_bank_account_currency=Decimal("1.00"),
        )
    )
    assert_refused(lambda: delete_bank_account(session, test_user.id, account.id), "has expense transactions")


def test_currency_with_bank_account(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    make.account(currency=currency)
    assert_refused(lambda: delete_currency(session, test_user.id, currency.id), "associated bank accounts")


def test_currency_with_income(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    make.income(make.account(), currency=currency)
    assert_refused(lambda: delete_currency(session, test_user.id, currency.id), "associated income transactions")


def test_currency_with_expense(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    make.expense(currency=currency)
    assert_refused(lambda: delete_currency(session, test_user.id, currency.id), "associated expense transactions")


def test_currency_with_liability(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    make.add(
        Liability(
            user_id=test_user.id,
            liability_category_id=make.liability_category().id,
            transaction_currency_id=currency.id,
            name="Loan",
            principal_amount=Decimal("100.00"),
        )
    )
    assert_refused(lambda: delete_currency(session, test_user.id, currency.id), "associated liabilities")


@pytest.mark.parametrize("linked", ["income", "expense", "bank_account"])
def test_linked_currency_cannot_change_iso_code(session: Session, test_user: User, make: Factory, linked: str):
    currency = make.currency()
    if linked == "income":
        make.income(make.account(), currency=currency)
    elif linked == "expense":
        make.expense(currency=currency)
    else:
        make.account(currency=currency)
    assert_refused(
        lambda: update_currency(session, test_user.id, currency.id, CurrencyUpdate.model_validate({"iso_code": "EUX"})),
        "has linked transactions",
    )


def test_unlinked_currency_can_change_iso_code(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    assert (
        update_currency(session, test_user.id, currency.id, CurrencyUpdate.model_validate({"iso_code": "EUX"})).iso_code
        == "EUX"
    )


def test_income_category_with_income(session: Session, test_user: User, make: Factory):
    category = make.income_category()
    make.income(make.account(), category=category)
    assert_refused(lambda: delete_income_category(session, test_user.id, category.id), "has associated incomes")


def test_income_category_with_subcategory(session: Session, test_user: User, make: Factory):
    parent = make.income_category("Parent")
    make.income_category("Child", parent=parent)
    assert_refused(lambda: delete_income_category(session, test_user.id, parent.id), "has subcategories")


def test_liability_category_with_liability(session: Session, test_user: User, make: Factory):
    category = make.add(LiabilityCategory(user_id=test_user.id, name="Loans"))
    make.add(
        Liability(
            user_id=test_user.id,
            liability_category_id=category.id,
            transaction_currency_id=test_user.base_currency_id,
            name="Loan",
            principal_amount=Decimal("100.00"),
        )
    )
    assert_refused(lambda: delete_liability_category(session, test_user.id, category.id), "has associated liabilities")


def test_product_with_expense_item(session: Session, test_user: User, make: Factory):
    product = make.product()
    make.add(
        ExpenseItem(
            user_id=test_user.id,
            expense_id=make.expense().id,
            product_id=product.id,
            quantity=Decimal("1"),
            unit_price=Decimal("1.00"),
        )
    )
    assert_refused(lambda: delete_product(session, test_user.id, product.id), "associated expense items")


def test_product_category_with_product(session: Session, test_user: User, make: Factory):
    category = make.product_category()
    make.product(category=category)
    assert_refused(lambda: delete_product_category(session, test_user.id, category.id), "has products")


def test_product_category_with_subcategory(session: Session, test_user: User, make: Factory):
    parent = make.product_category("Parent")
    make.product_category("Child", parent=parent)
    assert_refused(lambda: delete_product_category(session, test_user.id, parent.id), "has subcategories")


def test_shop_with_expense(session: Session, test_user: User, make: Factory):
    shop = make.shop()
    make.expense(shop=shop)
    assert_refused(lambda: delete_shop(session, test_user.id, shop.id), "has associated expenses")

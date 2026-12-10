"""Conversion of foreign amounts to the user's base currency.

`Currency.exchange_rate` is the amount of base currency per 1 unit of the currency (EURPLN = 4.3 means 1 EUR = 4.3 PLN),
so converting to the base currency multiplies by the rate. The test user's base currency is PLN.
"""

from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from backend.app.models.bank_account import AccountGroup, BankAccount
from backend.app.models.currency import Currency
from backend.app.models.expense import Expense, ExpenseItem, ExpensePaymentSplit
from backend.app.models.income import Income, IncomeCategory
from backend.app.models.product import Product, ProductCategory
from backend.app.models.shop import Shop
from backend.app.models.transfer import Transfer
from backend.app.models.user import User
from backend.tests.conftest import add_currency


@pytest.fixture
def eur(session: Session, test_user: User) -> Currency:
    return add_currency(session, test_user, "EUR", "4.3", name="Euro")


@pytest.fixture
def usd(session: Session, test_user: User) -> Currency:
    return add_currency(session, test_user, "USD", "4.0", name="US Dollar")


@pytest.fixture
def group(session: Session, test_user: User) -> AccountGroup:
    group = AccountGroup(user_id=test_user.id, name="Group")
    session.add(group)
    session.commit()
    return group


def make_account(session: Session, user: User, group: AccountGroup, currency: Currency) -> BankAccount:
    account = BankAccount(
        user_id=user.id, bank_account_group_id=group.id, currency_id=currency.id, name=f"{currency.iso_code} Account"
    )
    session.add(account)
    session.commit()
    return account


def test_expense_converts_by_multiplying_rate(
    session: Session, test_user: User, eur: Currency, usd: Currency, group: AccountGroup
):
    # EUR expense paid from a USD account, so neither currency is the base one.
    usd_account = make_account(session, test_user, group, usd)
    shop = Shop(user_id=test_user.id, name="Shop")
    category = ProductCategory(user_id=test_user.id, name="Food")
    session.add_all([shop, category])
    session.flush()
    product = Product(
        user_id=test_user.id, name="Cheese", product_category_id=category.id, package_size=Decimal("1"), unit="pcs"
    )
    session.add(product)
    session.flush()

    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=eur.id)
    session.add(expense)
    session.flush()
    item = ExpenseItem(
        user_id=test_user.id,
        expense_id=expense.id,
        product_id=product.id,
        quantity=Decimal("2"),
        unit_price=Decimal("10.00"),
    )
    split = ExpensePaymentSplit(
        user_id=test_user.id,
        expense_id=expense.id,
        bank_account_id=usd_account.id,
        amount_in_transaction_currency=Decimal("20.00"),
        amount_in_bank_account_currency=Decimal("21.50"),
    )
    session.add_all([item, split])
    session.commit()
    session.refresh(expense)

    assert item.unit_price_in_user_currency == Decimal("43.00")  # 10.00 EUR * 4.3
    assert item.total_price_in_user_currency == Decimal("86.00")  # 20.00 EUR * 4.3
    assert split.amount_in_user_currency == Decimal("86.00")
    assert expense.amount_paid_in_user_currency == Decimal("86.00")
    assert expense.items_total_in_user_currency == Decimal("86.00")


def test_expense_counts_what_base_currency_splits_charged(
    session: Session, test_user: User, eur: Currency, group: AccountGroup
):
    # 100 EUR, paid 60 EUR from a PLN account (charged 260 PLN, not 60 * 4.3 = 258) and 40 EUR from a EUR account.
    assert test_user.base_currency_id is not None
    pln_account = make_account(session, test_user, group, session.get_one(Currency, test_user.base_currency_id))
    eur_account = make_account(session, test_user, group, eur)
    shop = Shop(user_id=test_user.id, name="Shop")
    session.add(shop)
    session.flush()
    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=eur.id)
    session.add(expense)
    session.flush()
    session.add_all(
        [
            ExpensePaymentSplit(
                user_id=test_user.id,
                expense_id=expense.id,
                bank_account_id=pln_account.id,
                amount_in_transaction_currency=Decimal("60.00"),
                amount_in_bank_account_currency=Decimal("260.00"),
            ),
            ExpensePaymentSplit(
                user_id=test_user.id,
                expense_id=expense.id,
                bank_account_id=eur_account.id,
                amount_in_transaction_currency=Decimal("40.00"),
                amount_in_bank_account_currency=Decimal("40.00"),
            ),
        ]
    )
    session.commit()
    session.refresh(expense)

    splits = [split.amount_in_user_currency for split in expense.expense_payment_splits]
    assert sorted(splits) == [Decimal("172.00"), Decimal("260.00")]  # 40.00 EUR * 4.3, and what was charged
    assert expense.amount_paid == Decimal("100.00")
    assert expense.amount_paid_in_user_currency == Decimal("432.00")  # not 100.00 EUR * 4.3 = 430.00


def test_income_converts_by_multiplying_rate(
    session: Session, test_user: User, eur: Currency, usd: Currency, group: AccountGroup
):
    usd_account = make_account(session, test_user, group, usd)
    category = IncomeCategory(user_id=test_user.id, name="Salary")
    session.add(category)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=usd_account.id,
        income_category_id=category.id,
        transaction_currency_id=eur.id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("107.50"),
    )
    session.add(income)
    session.commit()

    assert income.amount_in_user_currency == Decimal("430.00")  # 100 EUR * 4.3


def test_income_conversion_rounds_half_up(
    session: Session, test_user: User, eur: Currency, usd: Currency, group: AccountGroup
):
    usd_account = make_account(session, test_user, group, usd)
    category = IncomeCategory(user_id=test_user.id, name="Salary")
    session.add(category)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=usd_account.id,
        income_category_id=category.id,
        transaction_currency_id=eur.id,
        amount_in_transaction_currency=Decimal("0.05"),
        amount_in_bank_account_currency=Decimal("0.05"),
    )
    session.add(income)
    session.commit()

    assert income.amount_in_user_currency == Decimal("0.22")  # 0.05 * 4.3 = 0.215 -> 0.22


def test_transfer_converts_by_multiplying_rate(
    session: Session, test_user: User, eur: Currency, usd: Currency, group: AccountGroup
):
    eur_account = make_account(session, test_user, group, eur)
    usd_account = make_account(session, test_user, group, usd)

    transfer = Transfer(
        user_id=test_user.id,
        from_account_id=eur_account.id,
        to_account_id=usd_account.id,
        amount_in_source_currency=Decimal("100.00"),
        amount_in_destination_currency=Decimal("107.50"),
    )
    session.add(transfer)
    session.commit()

    assert transfer.amount_in_user_currency == Decimal("430.00")  # 100 EUR * 4.3

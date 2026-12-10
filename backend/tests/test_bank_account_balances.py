from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from backend.app.models.bank_account import AccountGroup, BankAccount
from backend.app.models.currency import Currency
from backend.app.models.expense import Expense, ExpensePaymentSplit
from backend.app.models.income import Income, IncomeCategory
from backend.app.models.shop import Shop
from backend.app.models.transfer import Transfer
from backend.app.models.user import User


@pytest.fixture
def test_group(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Test Group")
    session.add(group)
    session.commit()
    session.refresh(group)
    return group


def test_bank_account_balance_calculation(session: Session, test_user: User, test_group: AccountGroup):
    # 1. Create a bank account
    account = BankAccount(
        user_id=test_user.id,
        bank_account_group_id=test_group.id,
        currency_id=test_user.base_currency_id,
        name="Balance Test Account",
    )
    session.add(account)
    session.commit()
    session.refresh(account)

    assert account.balance == Decimal("0.00")

    # 2. Add income
    cat = IncomeCategory(user_id=test_user.id, name="Salary")
    session.add(cat)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("1000.00"),
        amount_in_bank_account_currency=Decimal("1000.00"),
    )
    session.add(income)
    session.commit()
    session.refresh(account)

    assert account.balance == Decimal("1000.00")

    # 3. Add expense
    shop = Shop(user_id=test_user.id, name="Grocery Store")
    session.add(shop)
    session.flush()

    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=test_user.base_currency_id)
    session.add(expense)
    session.flush()

    split = ExpensePaymentSplit(
        user_id=test_user.id,
        expense_id=expense.id,
        bank_account_id=account.id,
        amount_in_transaction_currency=Decimal("150.50"),
        amount_in_bank_account_currency=Decimal("150.50"),
    )
    session.add(split)
    session.commit()
    session.refresh(account)

    assert account.balance == Decimal("849.50")

    # 4. Transfer FROM this account
    other_account = BankAccount(
        user_id=test_user.id,
        bank_account_group_id=test_group.id,
        currency_id=test_user.base_currency_id,
        name="Other Account",
    )
    session.add(other_account)
    session.commit()

    transfer_out = Transfer(
        user_id=test_user.id,
        from_account_id=account.id,
        to_account_id=other_account.id,
        amount_in_source_currency=Decimal("200.00"),
        amount_in_destination_currency=Decimal("200.00"),
    )
    session.add(transfer_out)
    session.commit()
    session.refresh(account)

    assert account.balance == Decimal("649.50")

    # 5. Transfer TO this account
    transfer_in = Transfer(
        user_id=test_user.id,
        from_account_id=other_account.id,
        to_account_id=account.id,
        amount_in_source_currency=Decimal("50.25"),
        amount_in_destination_currency=Decimal("50.25"),
    )
    session.add(transfer_in)
    session.commit()
    session.refresh(account)

    assert account.balance == Decimal("699.75")


def test_bank_account_balance_in_user_currency(session: Session, test_user: User, test_group: AccountGroup):
    # 1. Create a custom currency (e.g. USD) with exchange rate 4.0 (4 PLN for 1 USD)
    usd_currency = Currency(
        user_id=test_user.id, name="US Dollar", iso_code="USD", exchange_rate=Decimal("4.0"), is_custom=True
    )
    session.add(usd_currency)
    session.commit()
    session.refresh(usd_currency)

    # 2. Create a bank account in USD
    account = BankAccount(
        user_id=test_user.id, bank_account_group_id=test_group.id, currency_id=usd_currency.id, name="USD Account"
    )
    session.add(account)
    session.commit()
    session.refresh(account)

    # 3. Add income in USD
    cat = IncomeCategory(user_id=test_user.id, name="Freelance")
    session.add(cat)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=usd_currency.id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
    )
    session.add(income)
    session.commit()
    session.refresh(account)

    assert account.balance == Decimal("100.00")
    # balance_in_user_currency should be 100 * 4.0 = 400.00
    assert account.balance_in_user_currency == Decimal("400.00")

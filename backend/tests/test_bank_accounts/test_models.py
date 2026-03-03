from decimal import Decimal
from sqlmodel import Session
from backend.app.models import BankAccount, User, AccountGroup, Income, Expense, ExpensePaymentSplit, Transfer, Shop, IncomeCategory
from decimal import Decimal

from sqlmodel import Session

from backend.app.models import BankAccount, User, AccountGroup, Income, Expense, ExpensePaymentSplit, Transfer, Shop, \
    IncomeCategory


def test_bank_account_creation(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Test Group")
    session.add(group)
    session.flush()

    account = BankAccount(
        user_id=test_user.id,
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
        name="Test Account",
        note="Test Note"
    )
    session.add(account)
    session.commit()

    assert account.id is not None
    assert account.balance == Decimal("0.00")

def test_bank_account_balance_calculation(session: Session, test_user: User):
    # Setup group, currency, account
    group = AccountGroup(user_id=test_user.id, name="Test Group")
    session.add(group)
    session.flush()

    account = BankAccount(
        user_id=test_user.id,
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
        name="Balance Account"
    )
    session.add(account)
    session.flush()

    # Add income (+100)
    cat = IncomeCategory(user_id=test_user.id, name="Salary")
    session.add(cat)
    session.flush()
    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00")
    )
    session.add(income)

    # Add expense (-30)
    shop = Shop(user_id=test_user.id, name="Store")
    session.add(shop)
    session.flush()
    expense = Expense(
        user_id=test_user.id,
        shop_id=shop.id,
        transaction_currency_id=test_user.base_currency_id
    )
    session.add(expense)
    session.flush()
    split = ExpensePaymentSplit(
        user_id=test_user.id,
        expense_id=expense.id,
        bank_account_id=account.id,
        amount_in_transaction_currency=Decimal("30.00"),
        amount_in_bank_account_currency=Decimal("30.00")
    )
    session.add(split)

    # Add transfer out (-20)
    acc2 = BankAccount(
        user_id=test_user.id,
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
        name="Other Account"
    )
    session.add(acc2)
    session.flush()
    transfer_out = Transfer(
        user_id=test_user.id,
        from_account_id=account.id,
        to_account_id=acc2.id,
        amount_in_source_currency=Decimal("20.00"),
        amount_in_destination_currency=Decimal("20.00")
    )
    session.add(transfer_out)

    # Add transfer in (+15)
    transfer_in = Transfer(
        user_id=test_user.id,
        from_account_id=acc2.id,
        to_account_id=account.id,
        amount_in_source_currency=Decimal("15.00"),
        amount_in_destination_currency=Decimal("15.00")
    )
    session.add(transfer_in)

    session.commit()
    session.refresh(account)

    # 100 - 30 - 20 + 15 = 65
    assert account.balance == Decimal("65.00")
    assert account.balance_in_user_currency == Decimal("65.00")

def test_bank_account_balance_in_user_currency(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Test Group")
    session.add(group)
    session.flush()

    from backend.app.models import Currency
    usd = Currency(
        user_id=test_user.id,
        name="US Dollar",
        iso_code="USD",
        exchange_rate=Decimal("4.0"), # 1 USD = 4 PLN
        is_custom=True
    )
    session.add(usd)
    session.flush()

    account = BankAccount(
        user_id=test_user.id,
        bank_account_group_id=group.id,
        currency_id=usd.id,
        name="USD Account"
    )
    session.add(account)
    session.flush()

    cat = IncomeCategory(user_id=test_user.id, name="Gift")
    session.add(cat)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=usd.id,
        amount_in_transaction_currency=Decimal("50.00"),
        amount_in_bank_account_currency=Decimal("50.00")
    )
    session.add(income)
    session.commit()
    session.refresh(account)

    assert account.balance == Decimal("50.00")
    # 50 * 4.0 = 200
    assert account.balance_in_user_currency == Decimal("200.00")

import pytest
from decimal import Decimal
from sqlmodel import Session
from backend.app.models import Currency, User, BankAccount, Income, Expense, AccountGroup, IncomeCategory


def test_currency_model_basic(session: Session, test_user: User):
    currency = Currency(
        name="US Dollar",
        iso_code="USD",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id,
        is_custom=False
    )

    session.add(currency)
    session.commit()
    session.refresh(currency)

    assert currency.id is not None
    assert currency.updated_at is not None
    assert currency.user_id == test_user.id
    assert currency.is_custom is False


@pytest.mark.parametrize("name1, iso_code1, name2, iso_code2, valid", [
    ("Euro", "EUR", "Dollar", "USD", True),  # Valid
    ("Euro", "EUR", "Euro", "ISO", False),  # duplicate name
    ("Euro", "EUR", "Other Euro", "EUR", False),  # duplicate iso
    ("Euro", "EUR", "Euro", "EUR", False),  # duplicate name and iso
])
def test_currency_unique_constraints(session: Session, test_user: User, name1, iso_code1, name2, iso_code2, valid):
    # Create first currency
    currency1 = Currency(
        name=name1,
        iso_code=iso_code1,
        user_id=test_user.id,
        exchange_rate=Decimal("1.0")
    )
    session.add(currency1)
    session.commit()

    # Try duplicate
    currency2 = Currency(
        name=name2,
        iso_code=iso_code2,
        user_id=test_user.id,
        exchange_rate=Decimal("1.0")
    )
    session.add(currency2)

    if valid:
        session.commit()
        session.refresh(currency1)
        session.refresh(currency2)
        assert currency1.name != currency2.name
        assert currency1.iso_code != currency2.iso_code
    else:
        with pytest.raises(Exception):
            session.commit()


def test_currency_relationships(session: Session, test_user: User):
    # Create currency with relationships
    currency = Currency(
        name="Test Currency",
        iso_code="TST",
        user_id=test_user.id,
        exchange_rate=Decimal("1.0")
    )

    ag = AccountGroup(
        user_id=test_user.id,
        name="Account Group",
    )

    ic = IncomeCategory(
        user_id=test_user.id,
        name="Account Group",
    )
    session.add_all([ag, ic, currency])
    session.flush()
    session.refresh(ic)
    session.refresh(ag)
    session.refresh(currency)

    account = BankAccount(
        name="Test Account",
        currency=currency,
        user_id=test_user.id,
        account_group=ag
    )
    session.add(account)
    session.flush()
    session.refresh(account)

    income = Income(
        amount_in_transaction_currency=Decimal("100"),
        amount_in_bank_account_currency=Decimal("100"),
        transaction_currency=currency,
        user_id=test_user.id,
        bank_account=account,
        income_category=ic
    )

    session.add(income)
    session.commit()

    # Test relationships
    assert currency.bank_accounts == [account]
    assert currency.incomes == [income]
    assert currency.user == test_user


def test_currency_default_fields(session: Session, test_user: User):
    currency = Currency(
        name="Test Currency",
        iso_code="TST",
        user_id=test_user.id
    )
    session.add(currency)
    session.commit()
    session.refresh(currency)

    # Test default values
    assert currency.exchange_rate == Decimal("1.0")
    assert currency.is_custom is False
    assert currency.updated_at is not None


def test_currency_custom_flag(session: Session, test_user: User):
    custom_currency = Currency(
        name="Custom Token",
        iso_code="CTK",
        user_id=test_user.id,
        is_custom=True,
        exchange_rate=Decimal("100.0")
    )

    session.add(custom_currency)
    session.commit()

    assert custom_currency.is_custom is True
    assert custom_currency.exchange_rate == Decimal("100.0")

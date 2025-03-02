import pytest
from decimal import Decimal

from pydantic import ValidationError
from sqlmodel import Session, select
from fastapi import HTTPException
from backend.app.models import Currency, User, BankAccount, Income, Expense, AccountGroup, IncomeCategory
from backend.app.crud.currency import (
    create_currency,
    get_currency,
    get_currencies,
    update_currency,
    delete_currency,
    validate_currency_data_duplicates
)
from backend.app.schemas.currency import CurrencyCreate, CurrencyUpdate


@pytest.mark.parametrize("name, iso_code, exchange_rate, is_custom, valid", [
    ("US Dollar", "USD", "1.0", False, True),
    ("Euro", "EUR", "4.5", False, True),
    ("A" * 3, "ABC", "12345.6789", True, True),  # Min name length
    ("A" * 30, "ABC", "12345.6789", True, True),  # Max name length
])
def test_create_currency(session: Session, test_user: User, name, iso_code, exchange_rate, is_custom, valid):
    currency_data = CurrencyCreate(
        name=name,
        iso_code=iso_code,
        exchange_rate=Decimal(exchange_rate),
        is_custom=is_custom
    )

    if valid:
        currency = create_currency(session, test_user.id, currency_data)
        assert currency.name == name
        assert currency.iso_code == iso_code.upper()
        assert currency.user_id == test_user.id
    else:
        with pytest.raises(HTTPException) as exc:
            create_currency(session, test_user.id, currency_data)
        assert exc.value.status_code == 400


def test_duplicate_currency_creation(session: Session, test_user: User):
    currency_data = CurrencyCreate(name="Euro", iso_code="EUR", exchange_rate=Decimal("4.2"))


    # First creation should succeed
    create_currency(session, test_user.id, currency_data)
    session.commit()

    # Second creation should fail
    with pytest.raises(HTTPException) as exc:
        create_currency(session, test_user.id, currency_data)
    assert "already exists" in exc.value.detail
    assert exc.value.status_code == 400


@pytest.mark.parametrize("update_data,valid", [
    ({"name": "New Name"}, True),
    ({"iso_code": "GBP"}, True),
    ({"exchange_rate": "1.5"}, True),
])
def test_update_currency(session: Session, test_user: User, update_data, valid):
    # Create initial currency
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Original",
        iso_code="ORI",
        exchange_rate=Decimal(1.0)
    ))
    session.commit()
    session.refresh(currency)

    if valid:
        updated = update_currency(session, test_user.id, currency.id, CurrencyUpdate(**update_data))
        for key, value in update_data.items():
            assert getattr(updated, key) == (
                Decimal(value) if key == "exchange_rate" else value)
    else:
        with pytest.raises(HTTPException) as exc:
            update_currency(session, test_user.id, currency.id, CurrencyUpdate(**update_data))
        assert exc.value.status_code in (400, 422)  # this might be useful in api tests


def test_update_base_currency_constraints(session: Session, test_user: User):
    # Try changing exchange rate
    with pytest.raises(HTTPException) as exc:
        update_currency(session, test_user.id, test_user.base_currency_id,
                        CurrencyUpdate(exchange_rate=Decimal(2.0)))
    assert "must remain 1.0" in exc.value.detail

    # Try marking as custom
    with pytest.raises(HTTPException) as exc:
        update_currency(session, test_user.id, test_user.base_currency_id,
                        CurrencyUpdate(is_custom=True))
    assert "cannot be changed" in exc.value.detail


def test_delete_currency_constraints(session: Session, test_user: User):
    # Create currency with dependencies
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="With Dependencies",
        iso_code="DEP",
        exchange_rate=Decimal(1.0)
    ))

    # Create linked bank account and its Account Group
    ag = AccountGroup(
        user_id=test_user.id,
        name="Account Group",
    )
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Test Account",
        currency_id=currency.id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.commit()

    # Attempt deletion
    with pytest.raises(HTTPException) as exc:
        delete_currency(session, test_user.id, currency.id)
    assert "associated bank accounts" in exc.value.detail


def test_currency_relationships(session: Session, test_user: User):
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Test Currency",
        iso_code="TST",
        exchange_rate=Decimal(1.0)
    ))

    # Create related entities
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

    session.refresh(ag)
    session.refresh(ic)
    session.refresh(currency)

    account = BankAccount(
        name="Test Account",
        currency_id=currency.id,
        user_id=test_user.id,
        account_group=ag
    )
    session.add(account)
    session.flush()
    session.refresh(account)

    income = Income(
        amount_in_transaction_currency=100,
        amount_in_bank_account_currency=100,
        transaction_currency_id=currency.id,
        user_id=test_user.id,
        bank_account=account,
        income_category=ic
    )
    # expense = Expense( # TODO
    #     transaction_currency_id=currency.id,
    #     user_id=test_user.id,
    #     shop_id=1
    # )
    session.add(income)
    session.commit()
    session.refresh(income)

    # Verify relationships
    assert currency.incomes == [income]
    assert currency.bank_accounts == [account]
    # assert currency.expenses == [expense]


def test_currency_auto_timestamp(session: Session, test_user: User):
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Timestamp Test",
        iso_code="TMP",
        exchange_rate=Decimal(1.0)
    ))
    session.commit()
    session.refresh(currency)

    original_update = currency.updated_at

    # Update currency
    updated = update_currency(session, test_user.id, currency.id,
                              CurrencyUpdate(name="Updated"))
    session.commit()
    session.refresh(updated)
    assert updated.updated_at > original_update


@pytest.mark.parametrize("field,value", [
    ("name", "Test Currency"),
    ("iso_code", "TES"),
])
def test_duplicate_validation(session: Session, test_user: User, field, value):
    # Create initial currency
    create_currency(session, test_user.id, CurrencyCreate(
        name="Test Currency",
        iso_code="TES",
        exchange_rate=Decimal(1.0)
    ))

    # Test duplicate creation
    with pytest.raises(HTTPException) as exc:
        validate_currency_data_duplicates(
            session,
            test_user.id,
            CurrencyCreate(name="Test Currency", iso_code="TES"),
        )
    assert "already exists" in exc.value.detail

    # Test duplicate update
    new_currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Unique",
        iso_code="UNQ",
        exchange_rate=Decimal(1.0)
    ))
    with pytest.raises(HTTPException) as exc:
        validate_currency_data_duplicates(
            session,
            test_user.id,
            CurrencyUpdate(**{field: value}),
            new_currency.id
        )
    assert "already exists" in exc.value.detail

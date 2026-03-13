import pytest
from decimal import Decimal

from sqlmodel import Session
from fastapi import HTTPException
from backend.app.models import User, BankAccount, AccountGroup, Income, IncomeCategory, Shop, Expense
from backend.app.crud.currencies import (
    create_currency,
    update_currency,
    delete_currency,
    validate_currency_data_duplicates,
    update_currency_rates
)
from backend.app.schemas.currency import CurrencyCreate, CurrencyUpdate, CurrencyBulkRateUpdate, CurrencyRateUpdate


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


def test_delete_currency_with_income(session: Session, test_user: User):
    # Create currency
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Income Currency",
        iso_code="INC",
        exchange_rate=Decimal("1.0")
    ))
    session.add(currency)
    session.flush()

    # Setup for income
    ag = AccountGroup(user_id=test_user.id, name="Income Group")
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Income Account",
        currency_id=test_user.base_currency_id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.flush()

    ic = IncomeCategory(user_id=test_user.id, name="Income Category")
    session.add(ic)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=ic.id,
        transaction_currency_id=currency.id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00")
    )
    session.add(income)
    session.commit()

    # Attempt deletion
    with pytest.raises(HTTPException) as exc:
        delete_currency(session, test_user.id, currency.id)
    assert exc.value.status_code == 400
    assert "associated income transactions" in exc.value.detail


def test_delete_currency_with_expense(session: Session, test_user: User):
    # Create currency
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Expense Currency",
        iso_code="EXP",
        exchange_rate=Decimal("1.0")
    ))
    session.add(currency)
    session.flush()

    # Setup for expense
    shop = Shop(user_id=test_user.id, name="Test Shop")
    session.add(shop)
    session.flush()

    expense = Expense(
        user_id=test_user.id,
        shop_id=shop.id,
        transaction_currency_id=currency.id
    )
    session.add(expense)
    session.commit()

    # Attempt deletion
    with pytest.raises(HTTPException) as exc:
        delete_currency(session, test_user.id, currency.id)
    assert exc.value.status_code == 400
    assert "associated expense transactions" in exc.value.detail


def test_currency_auto_timestamp(session: Session, test_user: User):
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Timestamp Test",
        iso_code="TMP",
        exchange_rate=Decimal(1.0)
    ))
    session.commit()

    original_update = currency.updated_at
    session.refresh(currency)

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

def test_update_currency_with_income(session: Session, test_user: User):
    # Create non-custom currency
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Income Currency Update",
        iso_code="INC",
        exchange_rate=Decimal("1.0"),
        is_custom=False
    ))
    session.add(currency)
    session.flush()

    # Setup for income
    ag = AccountGroup(user_id=test_user.id, name="Income Group Update")
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Income Account Update",
        currency_id=test_user.base_currency_id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.flush()

    ic = IncomeCategory(user_id=test_user.id, name="Income Category Update")
    session.add(ic)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=ic.id,
        transaction_currency_id=currency.id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00")
    )
    session.add(income)
    session.commit()

    # Attempt update
    with pytest.raises(HTTPException) as exc:
        update_currency(session, test_user.id, currency.id, CurrencyUpdate(name="Updated Name INC"))
    assert exc.value.status_code == 400
    assert "Currency cannot be modified" in exc.value.detail


def test_update_currency_with_expense(session: Session, test_user: User):
    # Create non-custom currency
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Expense Currency Update",
        iso_code="EXP",
        exchange_rate=Decimal("1.0"),
        is_custom=False
    ))
    session.add(currency)
    session.flush()

    # Setup for expense
    shop = Shop(user_id=test_user.id, name="Test Shop Update")
    session.add(shop)
    session.flush()

    expense = Expense(
        user_id=test_user.id,
        shop_id=shop.id,
        transaction_currency_id=currency.id
    )
    session.add(expense)
    session.commit()

    # Attempt update
    with pytest.raises(HTTPException) as exc:
        update_currency(session, test_user.id, currency.id, CurrencyUpdate(name="Updated Name EXP"))
    assert exc.value.status_code == 400
    assert "Currency cannot be modified" in exc.value.detail


def test_update_currency_with_bank_account(session: Session, test_user: User):
    # Create non-custom currency
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Bank Account Currency Update",
        iso_code="BKA",
        exchange_rate=Decimal("1.0"),
        is_custom=False
    ))
    session.add(currency)
    session.flush()

    # Setup for bank account
    ag = AccountGroup(user_id=test_user.id, name="Bank Account Group Update")
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Test Account Update",
        currency_id=currency.id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.commit()

    # Attempt update
    with pytest.raises(HTTPException) as exc:
        update_currency(session, test_user.id, currency.id, CurrencyUpdate(name="Updated Name BKA"))
    assert exc.value.status_code == 400
    assert "Currency cannot be modified" in exc.value.detail


def test_update_custom_currency_with_transactions(session: Session, test_user: User):
    # Create custom currency
    currency = create_currency(session, test_user.id, CurrencyCreate(
        name="Custom Currency Update",
        iso_code="CUS",
        exchange_rate=Decimal("1.0"),
        is_custom=True
    ))
    session.add(currency)
    session.flush()

    # Setup for income (to link the currency)
    ag = AccountGroup(user_id=test_user.id, name="Custom Income Group")
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Custom Income Account",
        currency_id=test_user.base_currency_id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.flush()

    ic = IncomeCategory(user_id=test_user.id, name="Custom Income Category")
    session.add(ic)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=ic.id,
        transaction_currency_id=currency.id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00")
    )
    session.add(income)
    session.commit()

    # Attempt update (should succeed since is_custom=True)
    updated_currency = update_currency(session, test_user.id, currency.id, CurrencyUpdate(name="Updated Custom Name"))
    assert updated_currency.name == "Updated Custom Name"

def test_update_currency_rates_crud(session, test_user):
    # Setup
    eur = create_currency(session, test_user.id, CurrencyCreate(
        name="Euro",
        iso_code="EUR",
        exchange_rate=Decimal("4.3"),
        is_custom=False
    ))
    session.commit()

    bulk_update = CurrencyBulkRateUpdate(updates=[
        CurrencyRateUpdate(iso_code="EUR", exchange_rate=Decimal("4.6"))
    ])

    updated = update_currency_rates(session, test_user.id, bulk_update)
    assert len(updated) == 1
    assert updated[0].iso_code == "EUR"
    assert updated[0].exchange_rate == Decimal("4.6")

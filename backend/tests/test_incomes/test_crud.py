import pytest
from sqlmodel import Session
from fastapi import HTTPException
from datetime import datetime
from decimal import Decimal
from backend.app.crud.incomes import (
    get_income,
    get_incomes,
    create_income,
    update_income,
    delete_income
)
from backend.app.schemas import IncomeCreate, IncomeUpdate
from backend.app.models import User, Income, BankAccount, AccountGroup, IncomeCategory

@pytest.fixture
def test_setup(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Income Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id, name="Income Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(account)
    cat = IncomeCategory(user_id=test_user.id, name="Income Cat")
    session.add(cat)
    session.commit()
    return account, cat

def test_create_income_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income_in = IncomeCreate(
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    )
    income = create_income(session, test_user.id, income_in)
    session.commit()
    session.refresh(income)

    assert income.amount_in_transaction_currency == Decimal("100.00")
    assert income.user_id == test_user.id

def test_create_income_invalid_ba_crud(session: Session, test_user: User, test_setup):
    _, cat = test_setup
    income_in = IncomeCreate(
        bank_account_id=999,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    )
    with pytest.raises(HTTPException) as exc:
        create_income(session, test_user.id, income_in)
    assert "bank account" in exc.value.detail

def test_create_income_invalid_cat_crud(session: Session, test_user: User, test_setup):
    account, _ = test_setup
    income_in = IncomeCreate(
        bank_account_id=account.id,
        income_category_id=999,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    )
    with pytest.raises(HTTPException) as exc:
        create_income(session, test_user.id, income_in)
    assert "income category" in exc.value.detail

def test_create_income_invalid_curr_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income_in = IncomeCreate(
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=999,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    )
    with pytest.raises(HTTPException) as exc:
        create_income(session, test_user.id, income_in)
    assert "currency" in exc.value.detail

def test_get_income_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = create_income(session, test_user.id, IncomeCreate(
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    ))
    session.commit()

    fetched = get_income(session, test_user.id, income.id)
    assert fetched.id == income.id

def test_get_incomes_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    create_income(session, test_user.id, IncomeCreate(
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    ))
    session.commit()

    incomes = get_incomes(session, test_user.id)
    assert len(incomes) >= 1

def test_update_income_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = create_income(session, test_user.id, IncomeCreate(
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    ))
    session.commit()

    updated = update_income(session, test_user.id, income.id, IncomeUpdate(amount_in_transaction_currency=Decimal("150.00")))
    session.commit()
    assert updated.amount_in_transaction_currency == Decimal("150.00")

def test_update_income_validate_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = create_income(session, test_user.id, IncomeCreate(
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    ))
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_income(session, test_user.id, income.id, IncomeUpdate(bank_account_id=999))
    assert exc.value.status_code == 400

def test_delete_income_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = create_income(session, test_user.id, IncomeCreate(
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00"),
        income_date=datetime.utcnow()
    ))
    session.commit()

    delete_income(session, test_user.id, income.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_income(session, test_user.id, income.id)
    assert exc.value.status_code == 404

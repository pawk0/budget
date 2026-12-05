from datetime import UTC, datetime
from decimal import Decimal

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.incomes import (
    create_income,
    delete_income,
    get_income,
    get_incomes,
    update_income,
    validate_income_data,
)
from backend.app.models import AccountGroup, BankAccount, Currency, IncomeCategory, Liability, LiabilityCategory, User
from backend.app.schemas import IncomeCreate, IncomeUpdate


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
        income_date=datetime.now(UTC),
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
        income_date=datetime.now(UTC),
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
        income_date=datetime.now(UTC),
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
        income_date=datetime.now(UTC),
    )
    with pytest.raises(HTTPException) as exc:
        create_income(session, test_user.id, income_in)
    assert "currency" in exc.value.detail


def test_get_income_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = create_income(
        session,
        test_user.id,
        IncomeCreate(
            bank_account_id=account.id,
            income_category_id=cat.id,
            transaction_currency_id=test_user.base_currency_id,
            amount_in_transaction_currency=Decimal("100.00"),
            amount_in_bank_account_currency=Decimal("100.00"),
            income_date=datetime.now(UTC),
        ),
    )
    session.commit()

    fetched = get_income(session, test_user.id, income.id)
    assert fetched.id == income.id


def test_get_incomes_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    create_income(
        session,
        test_user.id,
        IncomeCreate(
            bank_account_id=account.id,
            income_category_id=cat.id,
            transaction_currency_id=test_user.base_currency_id,
            amount_in_transaction_currency=Decimal("100.00"),
            amount_in_bank_account_currency=Decimal("100.00"),
            income_date=datetime.now(UTC),
        ),
    )
    session.commit()

    incomes = get_incomes(session, test_user.id)
    assert len(incomes) >= 1


def test_update_income_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = create_income(
        session,
        test_user.id,
        IncomeCreate(
            bank_account_id=account.id,
            income_category_id=cat.id,
            transaction_currency_id=test_user.base_currency_id,
            amount_in_transaction_currency=Decimal("100.00"),
            amount_in_bank_account_currency=Decimal("100.00"),
            income_date=datetime.now(UTC),
        ),
    )
    session.commit()

    updated = update_income(
        session, test_user.id, income.id, IncomeUpdate(amount_in_transaction_currency=Decimal("150.00"))
    )
    session.commit()
    assert updated.amount_in_transaction_currency == Decimal("150.00")


def test_update_income_validate_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = create_income(
        session,
        test_user.id,
        IncomeCreate(
            bank_account_id=account.id,
            income_category_id=cat.id,
            transaction_currency_id=test_user.base_currency_id,
            amount_in_transaction_currency=Decimal("100.00"),
            amount_in_bank_account_currency=Decimal("100.00"),
            income_date=datetime.now(UTC),
        ),
    )
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_income(session, test_user.id, income.id, IncomeUpdate(bank_account_id=999))
    assert exc.value.status_code == 400


def test_delete_income_crud(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = create_income(
        session,
        test_user.id,
        IncomeCreate(
            bank_account_id=account.id,
            income_category_id=cat.id,
            transaction_currency_id=test_user.base_currency_id,
            amount_in_transaction_currency=Decimal("100.00"),
            amount_in_bank_account_currency=Decimal("100.00"),
            income_date=datetime.now(UTC),
        ),
    )
    session.commit()

    delete_income(session, test_user.id, income.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_income(session, test_user.id, income.id)
    assert exc.value.status_code == 404


def test_validate_income_data_success(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    ba, ic, cur = validate_income_data(session, test_user.id, account.id, cat.id, test_user.base_currency_id)
    assert ba.id == account.id
    assert ic.id == cat.id
    assert cur.id == test_user.base_currency_id


def test_validate_income_data_with_liability_success(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    l_cat = LiabilityCategory(user_id=test_user.id, name="L Cat")
    session.add(l_cat)
    session.flush()
    liability = Liability(
        user_id=test_user.id,
        liability_category_id=l_cat.id,
        transaction_currency_id=test_user.base_currency_id,
        name="Test Liability",
        principal_amount=Decimal("1000.00"),
    )
    session.add(liability)
    session.commit()

    ba, ic, cur = validate_income_data(
        session, test_user.id, account.id, cat.id, test_user.base_currency_id, liability.id
    )
    assert ba.id == account.id
    assert ic.id == cat.id
    assert cur.id == test_user.base_currency_id


def test_validate_income_data_invalid_bank_account(session: Session, test_user: User, test_setup):
    _, cat = test_setup
    with pytest.raises(HTTPException) as exc:
        validate_income_data(session, test_user.id, 999, cat.id, test_user.base_currency_id)
    assert exc.value.status_code == 400
    assert "bank account" in exc.value.detail.lower()


def test_validate_income_data_wrong_user_bank_account(session: Session, test_user: User, test_setup):
    _, cat = test_setup
    other_user = User(login="other", password_hash="hash")
    session.add(other_user)
    session.flush()
    group = AccountGroup(user_id=other_user.id, name="Other Group")
    session.add(group)
    session.flush()
    other_account = BankAccount(
        user_id=other_user.id, name="Other Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(other_account)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        validate_income_data(session, test_user.id, other_account.id, cat.id, test_user.base_currency_id)
    assert exc.value.status_code == 400
    assert "bank account" in exc.value.detail.lower()


def test_validate_income_data_invalid_income_category(session: Session, test_user: User, test_setup):
    account, _ = test_setup
    with pytest.raises(HTTPException) as exc:
        validate_income_data(session, test_user.id, account.id, 999, test_user.base_currency_id)
    assert exc.value.status_code == 400
    assert "income category" in exc.value.detail.lower()


def test_validate_income_data_wrong_user_income_category(session: Session, test_user: User, test_setup):
    account, _ = test_setup
    other_user = User(login="other2", password_hash="hash")
    session.add(other_user)
    session.flush()
    other_cat = IncomeCategory(user_id=other_user.id, name="Other Cat")
    session.add(other_cat)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        validate_income_data(session, test_user.id, account.id, other_cat.id, test_user.base_currency_id)
    assert exc.value.status_code == 400
    assert "income category" in exc.value.detail.lower()


def test_validate_income_data_invalid_currency(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    with pytest.raises(HTTPException) as exc:
        validate_income_data(session, test_user.id, account.id, cat.id, 999)
    assert exc.value.status_code == 400
    assert "currency" in exc.value.detail.lower()


def test_validate_income_data_wrong_user_currency(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    other_user = User(login="other3", password_hash="hash")
    session.add(other_user)
    session.flush()
    other_cur = Currency(user_id=other_user.id, name="Other", iso_code="OTH", exchange_rate=Decimal("1.0"))
    session.add(other_cur)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        validate_income_data(session, test_user.id, account.id, cat.id, other_cur.id)
    assert exc.value.status_code == 400
    assert "currency" in exc.value.detail.lower()


def test_validate_income_data_invalid_liability(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    with pytest.raises(HTTPException) as exc:
        validate_income_data(session, test_user.id, account.id, cat.id, test_user.base_currency_id, 999)
    assert exc.value.status_code == 400
    assert "liability" in exc.value.detail.lower()


def test_validate_income_data_wrong_user_liability(session: Session, test_user: User, test_setup):
    account, cat = test_setup
    other_user = User(login="other4", password_hash="hash")
    session.add(other_user)
    session.flush()
    l_cat = LiabilityCategory(user_id=other_user.id, name="L Cat Other")
    session.add(l_cat)
    session.flush()
    other_liability = Liability(
        user_id=other_user.id,
        liability_category_id=l_cat.id,
        transaction_currency_id=test_user.base_currency_id,
        name="Other Liability",
        principal_amount=Decimal("1000.00"),
    )
    session.add(other_liability)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        validate_income_data(session, test_user.id, account.id, cat.id, test_user.base_currency_id, other_liability.id)
    assert exc.value.status_code == 400
    assert "liability" in exc.value.detail.lower()

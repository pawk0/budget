import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session
from datetime import datetime, UTC
from backend.app.models import User, Income, BankAccount, AccountGroup, IncomeCategory

@pytest.fixture
def test_setup(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Income API Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id, name="Income API Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(account)
    cat = IncomeCategory(user_id=test_user.id, name="Income API Cat")
    session.add(cat)
    session.commit()
    return account, cat

def test_create_income_api(client: TestClient, test_user: User, test_setup):
    account, cat = test_setup
    response = client.post(
        "/api/incomes",
        json={
            "bank_account_id": account.id,
            "income_category_id": cat.id,
            "transaction_currency_id": test_user.base_currency_id,
            "amount_in_transaction_currency": "200.00",
            "amount_in_bank_account_currency": "200.00",
            "income_date": datetime.now(UTC).isoformat()
        }
    )
    assert response.status_code == 201
    assert response.json()["amount_in_transaction_currency"] == "200.00"

def test_get_income_api(client: TestClient, session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=100,
        amount_in_bank_account_currency=100,
        income_date=datetime.now(UTC)
    )
    session.add(income)
    session.commit()

    response = client.get(f"/api/incomes/{income.id}")
    assert response.status_code == 200
    assert response.json()["amount_in_transaction_currency"] == "100.00"

def test_get_incomes_api(client: TestClient, session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=100,
        amount_in_bank_account_currency=100,
        income_date=datetime.now(UTC)
    )
    session.add(income)
    session.commit()

    response = client.get("/api/incomes")
    assert response.status_code == 200
    assert len(response.json()) >= 1

def test_update_income_api(client: TestClient, session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=100,
        amount_in_bank_account_currency=100,
        income_date=datetime.now(UTC)
    )
    session.add(income)
    session.commit()

    response = client.patch(
        f"/api/incomes/{income.id}",
        json={"amount_in_transaction_currency": "250.00"}
    )
    assert response.status_code == 200
    assert response.json()["amount_in_transaction_currency"] == "250.00"

def test_delete_income_api(client: TestClient, session: Session, test_user: User, test_setup):
    account, cat = test_setup
    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=100,
        amount_in_bank_account_currency=100,
        income_date=datetime.now(UTC)
    )
    session.add(income)
    session.commit()

    response = client.delete(f"/api/incomes/{income.id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/incomes/{income.id}")
    assert response.status_code == 404

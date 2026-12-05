from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.models import AccountGroup, BankAccount, IncomeCategory, User


@pytest.fixture
def test_setup(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Income API Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id,
        name="Income API Acc",
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
    )
    session.add(account)
    cat = IncomeCategory(user_id=test_user.id, name="Income API Cat")
    session.add(cat)
    session.commit()
    return account, cat


def test_income_api(client: TestClient, test_user: User, test_setup):
    account, cat = test_setup

    # Create Income
    response = client.post(
        "/api/incomes",
        json={
            "bank_account_id": account.id,
            "income_category_id": cat.id,
            "transaction_currency_id": test_user.base_currency_id,
            "amount_in_transaction_currency": "200.00",
            "amount_in_bank_account_currency": "200.00",
            "income_date": datetime.now(UTC).isoformat(),
        },
    )
    assert response.status_code == 201
    assert response.json()["amount_in_transaction_currency"] == "200.00"
    income_id = response.json()["id"]

    # Get Income
    response = client.get(f"/api/incomes/{income_id}")
    assert response.status_code == 200
    assert response.json()["amount_in_transaction_currency"] == "200.00"

    # List Incomes
    response = client.get("/api/incomes")
    assert response.status_code == 200
    assert len(response.json()) >= 1

    # Update Income
    response = client.patch(f"/api/incomes/{income_id}", json={"amount_in_transaction_currency": "250.00"})
    assert response.status_code == 200
    assert response.json()["amount_in_transaction_currency"] == "250.00"

    # Delete Income
    response = client.delete(f"/api/incomes/{income_id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/incomes/{income_id}")
    assert response.status_code == 404

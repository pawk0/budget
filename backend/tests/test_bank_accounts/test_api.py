import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session
from backend.app.models import User, AccountGroup, BankAccount

@pytest.fixture
def test_group(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="API Group")
    session.add(group)
    session.commit()
    session.refresh(group)
    return group

def test_create_bank_account_api(client: TestClient, test_group: AccountGroup, test_user: User):
    response = client.post(
        "/api/bank-accounts",
        json={
            "name": "API Account",
            "bank_account_group_id": test_group.id,
            "currency_id": test_user.base_currency_id
        }
    )
    assert response.status_code == 201
    assert response.json()["name"] == "API Account"

def test_get_bank_account_api(client: TestClient, session: Session, test_group: AccountGroup, test_user: User):
    account = BankAccount(
        user_id=test_user.id,
        name="Get Account API",
        bank_account_group_id=test_group.id,
        currency_id=test_user.base_currency_id
    )
    session.add(account)
    session.commit()

    response = client.get(f"/api/bank-accounts/{account.id}")
    assert response.status_code == 200
    assert response.json()["name"] == "Get Account API"

def test_get_bank_accounts_api(client: TestClient, session: Session, test_group: AccountGroup, test_user: User):
    account1 = BankAccount(
        user_id=test_user.id,
        name="Acc 1 API",
        bank_account_group_id=test_group.id,
        currency_id=test_user.base_currency_id
    )
    session.add(account1)
    session.commit()

    response = client.get("/api/bank-accounts")
    assert response.status_code == 200
    assert len(response.json()) >= 1

def test_update_bank_account_api(client: TestClient, session: Session, test_group: AccountGroup, test_user: User):
    account = BankAccount(
        user_id=test_user.id,
        name="Old Name API",
        bank_account_group_id=test_group.id,
        currency_id=test_user.base_currency_id
    )
    session.add(account)
    session.commit()

    response = client.patch(
        f"/api/bank-accounts/{account.id}",
        json={"name": "New Name API"}
    )
    assert response.status_code == 200
    assert response.json()["name"] == "New Name API"

def test_delete_bank_account_api(client: TestClient, session: Session, test_group: AccountGroup, test_user: User):
    account = BankAccount(
        user_id=test_user.id,
        name="Delete Me API",
        bank_account_group_id=test_group.id,
        currency_id=test_user.base_currency_id
    )
    session.add(account)
    session.commit()

    response = client.delete(f"/api/bank-accounts/{account.id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/bank-accounts/{account.id}")
    assert response.status_code == 404

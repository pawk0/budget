import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session
from backend.app.models import User, AccountGroup, BankAccount
from backend.app.schemas import AccountGroupCreate

def test_create_account_group_api(client: TestClient, session: Session, test_user: User):
    response = client.post(
        "/api/account-groups",
        json={"name": "API Group", "note": "API Note"}
    )
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "API Group"
    assert data["id"] is not None

def test_get_account_group_api(client: TestClient, session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Get API Group")
    session.add(group)
    session.commit()

    response = client.get(f"/api/account-groups/{group.id}")
    assert response.status_code == 200
    assert response.json()["name"] == "Get API Group"

def test_get_account_groups_api(client: TestClient, session: Session, test_user: User):
    group1 = AccountGroup(user_id=test_user.id, name="Group 1")
    group2 = AccountGroup(user_id=test_user.id, name="Group 2")
    session.add(group1)
    session.add(group2)
    session.commit()

    response = client.get("/api/account-groups")
    assert response.status_code == 200
    data = response.json()
    assert len(data) >= 2

def test_update_account_group_api(client: TestClient, session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Old Name")
    session.add(group)
    session.commit()

    response = client.patch(
        f"/api/account-groups/{group.id}",
        json={"name": "New Name"}
    )
    assert response.status_code == 200
    assert response.json()["name"] == "New Name"

def test_delete_account_group_api(client: TestClient, session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Delete Me")
    session.add(group)
    session.commit()

    response = client.delete(f"/api/account-groups/{group.id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/account-groups/{group.id}")
    assert response.status_code == 404

def test_delete_account_group_with_accounts_api(client: TestClient, session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Has Accounts API")
    session.add(group)
    session.flush()

    account = BankAccount(
        name="Test Account API",
        user_id=test_user.id,
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id
    )
    session.add(account)
    session.commit()

    response = client.delete(f"/api/account-groups/{group.id}")
    assert response.status_code == 400
    assert "has bank accounts" in response.json()["detail"]

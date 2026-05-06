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

def test_bank_account_api(client: TestClient, test_group: AccountGroup, test_user: User):
    # Create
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
    account_id = response.json()["id"]

    # Get
    response = client.get(f"/api/bank-accounts/{account_id}")
    assert response.status_code == 200
    assert response.json()["name"] == "API Account"

    # List
    response = client.get("/api/bank-accounts")
    assert response.status_code == 200
    assert len(response.json()) >= 1

    # Update
    response = client.patch(
        f"/api/bank-accounts/{account_id}",
        json={"name": "New Name API"}
    )
    assert response.status_code == 200
    assert response.json()["name"] == "New Name API"

    # Delete
    response = client.delete(f"/api/bank-accounts/{account_id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/bank-accounts/{account_id}")
    assert response.status_code == 404

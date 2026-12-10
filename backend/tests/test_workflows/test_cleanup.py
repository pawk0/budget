from fastapi import status
from fastapi.testclient import TestClient

from backend.app.models.user import User


def test_delete_in_dependency_order(client: TestClient, test_user: User):
    # 1. Setup
    response = client.post("/api/account-groups", json={"name": "Temp Group"})
    group_id = response.json()["id"]

    response = client.post(
        "/api/bank-accounts",
        json={"bank_account_group_id": group_id, "currency_id": test_user.base_currency_id, "name": "Temp Acc"},
    )
    acc_id = response.json()["id"]

    # 2. Try to delete group while it has an account
    response = client.delete(f"/api/account-groups/{group_id}")
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "has bank accounts" in response.json()["detail"]

    # 3. Add transaction to account
    response = client.post("/api/income-categories", json={"name": "Temp Cat"})
    cat_id = response.json()["id"]

    response = client.post(
        "/api/incomes",
        json={
            "bank_account_id": acc_id,
            "income_category_id": cat_id,
            "transaction_currency_id": test_user.base_currency_id,
            "amount_in_transaction_currency": "10.00",
            "amount_in_bank_account_currency": "10.00",
            "income_date": "2024-03-01T10:00:00Z",
        },
    )
    income_id = response.json()["id"]

    # 4. Try to delete account while it has transactions
    response = client.delete(f"/api/bank-accounts/{acc_id}")
    assert response.status_code == status.HTTP_400_BAD_REQUEST

    # 5. Cleanup
    # Delete income first
    response = client.delete(f"/api/incomes/{income_id}")
    assert response.status_code == status.HTTP_204_NO_CONTENT

    # Now delete account
    response = client.delete(f"/api/bank-accounts/{acc_id}")
    assert response.status_code == status.HTTP_204_NO_CONTENT

    # Now delete group
    response = client.delete(f"/api/account-groups/{group_id}")
    assert response.status_code == status.HTTP_204_NO_CONTENT

    # Verify everything is gone
    assert client.get(f"/api/account-groups/{group_id}").status_code == 404
    assert client.get(f"/api/bank-accounts/{acc_id}").status_code == 404
    assert client.get(f"/api/incomes/{income_id}").status_code == 404

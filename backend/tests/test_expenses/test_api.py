from datetime import datetime, UTC
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from backend.app.models import User, Shop, BankAccount, AccountGroup, Product, ProductCategory


@pytest.fixture
def test_setup(session: Session, test_user: User):
    shop = Shop(user_id=test_user.id, name="Expense API Shop")
    session.add(shop)
    group = AccountGroup(user_id=test_user.id, name="Expense API Group")
    session.add(group)
    session.flush()
    account = BankAccount(user_id=test_user.id, name="Expense API Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id)
    session.add(account)

    group2 = AccountGroup(user_id=test_user.id, name="Expense API Group 2")
    session.add(group2)
    session.flush()
    account2 = BankAccount(user_id=test_user.id, name="Expense API Acc 2", bank_account_group_id=group2.id, currency_id=test_user.base_currency_id)
    session.add(account2)

    cat = ProductCategory(user_id=test_user.id, name="Expense API Cat")
    session.add(cat)
    session.flush()
    product = Product(user_id=test_user.id, name="Expense API Prod", product_category_id=cat.id, package_size=Decimal("1"), unit="pcs", barcode=None)
    session.add(product)
    session.commit()
    return shop, account, account2, product

def test_expense_api(client: TestClient, test_user: User, test_setup):
    shop, account, account2, product = test_setup

    # Create Expense
    response = client.post("/api/expenses", json={
        "shop_id": shop.id,
        "transaction_currency_id": test_user.base_currency_id,
        "expense_date": datetime.now(UTC).isoformat()
    })
    assert response.status_code == 201
    expense_id = response.json()["id"]

    # Get Expense
    response = client.get(f"/api/expenses/{expense_id}")
    assert response.status_code == 200

    # Create Item
    response = client.post(f"/api/expenses/{expense_id}/items", json={
        "product_id": product.id,
        "quantity": "2.0",
        "unit_price": "10.00"
    })
    assert response.status_code == 201
    assert response.json()["total_price"] == "20.00"
    item_id = response.json()["id"]

    # Create Split
    response = client.post(f"/api/expenses/{expense_id}/payment-splits", json={
        "bank_account_id": account.id,
        "amount_in_transaction_currency": "20.00",
        "amount_in_bank_account_currency": "20.00"
    })
    assert response.status_code == 201
    split_id = response.json()["id"]

    # Duplicate Split
    response = client.post(f"/api/expenses/{expense_id}/payment-splits", json={
        "bank_account_id": account.id,
        "amount_in_transaction_currency": "10.00",
        "amount_in_bank_account_currency": "10.00"
    })
    assert response.status_code == 400
    assert "Bank account already has a payment split for this expense" in response.json()["detail"]

    # Create Second Split for update conflict test
    response = client.post(f"/api/expenses/{expense_id}/payment-splits", json={
        "bank_account_id": account2.id,
        "amount_in_transaction_currency": "10.00",
        "amount_in_bank_account_currency": "10.00"
    })
    assert response.status_code == 201
    split_id_2 = response.json()["id"]

    # List all
    assert len(client.get("/api/expenses").json()) >= 1
    assert len(client.get(f"/api/expenses/{expense_id}/items").json()) == 1
    assert len(client.get(f"/api/expenses/{expense_id}/payment-splits").json()) == 2

    # Get Item
    response = client.get(f"/api/expenses/{expense_id}/items/{item_id}")
    assert response.status_code == 200

    # Update Item
    response = client.patch(f"/api/expenses/{expense_id}/items/{item_id}", json={"quantity": "5.0"})
    assert response.status_code == 200

    # Get Split
    response = client.get(f"/api/expenses/{expense_id}/payment-splits/{split_id}")
    assert response.status_code == 200

    # Update Split
    response = client.patch(f"/api/expenses/{expense_id}/payment-splits/{split_id}", json={"amount_in_transaction_currency": "30.00"})
    assert response.status_code == 200

    # Update Split - Conflict Duplicate
    response = client.patch(f"/api/expenses/{expense_id}/payment-splits/{split_id_2}", json={"bank_account_id": account.id})
    assert response.status_code == 400
    assert "Bank account already has a payment split for this expense" in response.json()["detail"]

    # Update Expense
    response = client.patch(f"/api/expenses/{expense_id}", json={"note": "API Update"})
    assert response.status_code == 200

    # Delete Item
    response = client.delete(f"/api/expenses/{expense_id}/items/{item_id}")
    assert response.status_code == 204

    # Delete Split
    response = client.delete(f"/api/expenses/{expense_id}/payment-splits/{split_id}")
    assert response.status_code == 204

    # Delete Expense
    response = client.delete(f"/api/expenses/{expense_id}")
    assert response.status_code == 204

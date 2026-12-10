"""One of everything, created through the API the way a new user would set up their budget, then read back."""

from decimal import Decimal

from fastapi import status
from fastapi.testclient import TestClient

from backend.app.models.user import User


def test_create_every_kind_of_resource(client: TestClient, test_user: User):
    # Create USD Currency
    response = client.post("/api/currencies", json={"name": "Dollar", "iso_code": "USD", "exchange_rate": "1.0"})
    assert response.status_code == status.HTTP_201_CREATED
    usd_id = response.json()["id"]

    # Create EUR Currency
    response = client.post("/api/currencies", json={"name": "Euro", "iso_code": "EUR", "exchange_rate": "0.85"})
    assert response.status_code == status.HTTP_201_CREATED
    eur_id = response.json()["id"]

    # Create Account Group
    response = client.post("/api/account-groups", json={"name": "Main Accounts"})
    assert response.status_code == status.HTTP_201_CREATED
    account_group_id = response.json()["id"]

    # Create Bank Accounts
    response = client.post(
        "/api/bank-accounts",
        json={"bank_account_group_id": account_group_id, "currency_id": usd_id, "name": "USD Account"},
    )
    assert response.status_code == status.HTTP_201_CREATED
    bank_account_usd_id = response.json()["id"]

    response = client.post(
        "/api/bank-accounts",
        json={"bank_account_group_id": account_group_id, "currency_id": eur_id, "name": "EUR Account"},
    )
    assert response.status_code == status.HTTP_201_CREATED
    bank_account_eur_id = response.json()["id"]

    # Create Product Category
    response = client.post("/api/product-categories", json={"name": "Groceries"})
    assert response.status_code == status.HTTP_201_CREATED
    product_category_id = response.json()["id"]

    # Create Product
    response = client.post(
        "/api/products",
        json={"name": "Milk", "barcode": "123456789", "product_category_id": product_category_id, "unit": "L"},
    )
    assert response.status_code == status.HTTP_201_CREATED
    product_id = response.json()["id"]

    # Create Shop
    response = client.post("/api/shops", json={"name": "Supermarket"})
    assert response.status_code == status.HTTP_201_CREATED
    shop_id = response.json()["id"]

    # Create Income Category
    response = client.post("/api/income-categories", json={"name": "Salary"})
    assert response.status_code == status.HTTP_201_CREATED
    income_category_id = response.json()["id"]

    # Create Income
    response = client.post(
        "/api/incomes",
        json={
            "bank_account_id": bank_account_usd_id,
            "income_category_id": income_category_id,
            "transaction_currency_id": usd_id,
            "amount_in_transaction_currency": "5000.00",
            "amount_in_bank_account_currency": "5000.00",
            "income_date": "2024-02-16T10:00:00Z",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    income_id = response.json()["id"]

    # Create Transfer
    response = client.post(
        "/api/transfers",
        json={
            "from_account_id": bank_account_usd_id,
            "to_account_id": bank_account_eur_id,
            "amount_in_source_currency": "1000.00",
            "amount_in_destination_currency": "850.00",
            "transfer_date": "2024-02-16T10:00:00Z",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    transfer_id = response.json()["id"]

    # Create Expense
    response = client.post(
        "/api/expenses",
        json={"shop_id": shop_id, "transaction_currency_id": usd_id, "expense_date": "2024-02-16T10:00:00Z"},
    )
    assert response.status_code == status.HTTP_201_CREATED
    expense_id = response.json()["id"]

    # Create Expense Item
    response = client.post(
        f"/api/expenses/{expense_id}/items", json={"product_id": product_id, "quantity": "2.0", "unit_price": "3.99"}
    )
    assert response.status_code == status.HTTP_201_CREATED

    # Create Expense Payment Split
    response = client.post(
        f"/api/expenses/{expense_id}/payment-splits",
        json={
            "bank_account_id": bank_account_usd_id,
            "amount_in_transaction_currency": "100.00",
            "amount_in_bank_account_currency": "100.00",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED

    # Create Tag
    response = client.post("/api/tags", json={"name": "Urgent"})
    assert response.status_code == status.HTTP_201_CREATED
    tag_id = response.json()["id"]

    # Add Tag to Income
    response = client.post(f"/api/incomes/{income_id}/tags/{tag_id}")
    assert response.status_code == status.HTTP_201_CREATED

    # Add Tag to Transfer
    response = client.post(f"/api/transfers/{transfer_id}/tags/{tag_id}")
    assert response.status_code == status.HTTP_201_CREATED

    # Add Tag to Expense
    response = client.post(f"/api/expenses/{expense_id}/tags/{tag_id}")
    assert response.status_code == status.HTTP_201_CREATED

    # What was stored, read back through the API
    def balance(account_id: int) -> Decimal:
        return Decimal(client.get(f"/api/bank-accounts/{account_id}").json()["balance"])

    assert balance(bank_account_usd_id) == Decimal("3900.00")  # 5000 income - 1000 transfer - 100 expense
    assert balance(bank_account_eur_id) == Decimal("850.00")

    items = client.get(f"/api/expenses/{expense_id}/items").json()
    assert [(item["product_id"], Decimal(item["quantity"])) for item in items] == [(product_id, Decimal(2))]

    tag = client.get(f"/api/tags/{tag_id}").json()
    assert (tag["income_ids"], tag["transfer_ids"], tag["expense_ids"]) == ([income_id], [transfer_id], [expense_id])

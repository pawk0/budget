from fastapi import status


def test_e2e_create_resources(client, test_user):
    # Create USD Currency
    response = client.post("/api/currencies/", json={
        "name": "Dollar",
        "iso_code": "USD",
        "exchange_rate": "1.0"
    })
    assert response.status_code == status.HTTP_201_CREATED
    usd_id = response.json()["id"]

    # Create EUR Currency
    response = client.post("/api/currencies/", json={
        "name": "Euro",
        "iso_code": "EUR",
        "exchange_rate": "0.85"
    })
    assert response.status_code == status.HTTP_201_CREATED
    eur_id = response.json()["id"]

    # Create Account Group
    response = client.post("/api/account-groups/", json={"name": "Main Accounts"})
    assert response.status_code == status.HTTP_201_CREATED
    account_group_id = response.json()["id"]

    # Create Bank Accounts
    response = client.post("/api/bank-accounts/", json={
        "bank_account_group_id": account_group_id,
        "currency_id": usd_id,
        "name": "USD Account"
    })
    assert response.status_code == status.HTTP_201_CREATED
    bank_account_usd_id = response.json()["id"]

    response = client.post("/api/bank-accounts/", json={
        "bank_account_group_id": account_group_id,
        "currency_id": eur_id,
        "name": "EUR Account"
    })
    assert response.status_code == status.HTTP_201_CREATED
    bank_account_eur_id = response.json()["id"]

    # Create Product Category
    response = client.post("/api/product-categories/", json={"name": "Groceries"})
    assert response.status_code == status.HTTP_201_CREATED
    product_category_id = response.json()["id"]

    # Create Product
    response = client.post("/api/products/", json={
        "name": "Milk",
        "barcode": "123456789",
        "product_category_id": product_category_id,
        "unit": "L"
    })
    assert response.status_code == status.HTTP_201_CREATED
    product_id = response.json()["id"]

    # Create Shop
    response = client.post("/api/shops/", json={"name": "Supermarket"})
    assert response.status_code == status.HTTP_201_CREATED
    shop_id = response.json()["id"]

    # Create Income Category
    response = client.post("/api/income-categories/", json={"name": "Salary"})
    assert response.status_code == status.HTTP_201_CREATED
    income_category_id = response.json()["id"]

    # Create Income
    response = client.post("/api/incomes/", json={
        "bank_account_id": bank_account_usd_id,
        "income_category_id": income_category_id,
        "transaction_currency_id": usd_id,
        "amount_in_transaction_currency": "5000.00",
        "amount_in_bank_account_currency": "5000.00",
        "income_date": "2024-02-16T10:00:00Z"
    })
    assert response.status_code == status.HTTP_201_CREATED
    income_id = response.json()["id"]

    # Create Transfer
    response = client.post("/api/transfers/", json={
        "from_account_id": bank_account_usd_id,
        "to_account_id": bank_account_eur_id,
        "amount_in_source_currency": "1000.00",
        "amount_in_destination_currency": "850.00",
        "transfer_date": "2024-02-16T10:00:00Z"
    })
    assert response.status_code == status.HTTP_201_CREATED
    transfer_id = response.json()["id"]

    # Create Expense
    response = client.post("/api/expenses/", json={
        "shop_id": shop_id,
        "transaction_currency_id": usd_id,
        "expense_date": "2024-02-16T10:00:00Z"
    })
    assert response.status_code == status.HTTP_201_CREATED
    expense_id = response.json()["id"]

    # Create Expense Item
    response = client.post("/api/expenses/items", json={
        "expense_id": expense_id,
        "product_id": product_id,
        "quantity": "2.0",
        "unit_price": "3.99",
        "total_price": "7.98"
    })
    assert response.status_code == status.HTTP_201_CREATED

    # Create Expense Payment Split
    response = client.post("/api/expenses/payment-splits", json={
        "expense_id": expense_id,
        "bank_account_id": bank_account_usd_id,
        "amount_in_transaction_currency": "100.00",
        "amount_in_bank_account_currency": "100.00"
    })
    assert response.status_code == status.HTTP_201_CREATED

    # Create Tag
    response = client.post("/api/tags/", json={"name": "Urgent"})
    assert response.status_code == status.HTTP_201_CREATED
    tag_id = response.json()["id"]

    # Add Tag to Income
    response = client.post("/api/tags/income", json={
        "tag_id": tag_id,
        "income_id": income_id
    })
    assert response.status_code == status.HTTP_201_CREATED

    # Add Tag to Transfer
    response = client.post("/api/tags/transfer", json={
        "tag_id": tag_id,
        "transfer_id": transfer_id
    })
    assert response.status_code == status.HTTP_201_CREATED

    # Add Tag to Expense
    response = client.post("/api/tags/expense", json={
        "tag_id": tag_id,
        "expense_id": expense_id
    })
    assert response.status_code == status.HTTP_201_CREATED

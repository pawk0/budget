from decimal import Decimal

from fastapi.testclient import TestClient

from backend.app.models.user import User


def test_balances_across_currencies(client: TestClient, test_user: User):
    # 1. Setup Currencies
    # User base currency is PLN (created in test_user fixture)
    # Create USD
    response = client.post(
        "/api/currencies",
        json={
            "name": "US Dollar",
            "iso_code": "USD",
            "exchange_rate": "4.0",  # 1 USD = 4 PLN
        },
    )
    usd_id = response.json()["id"]

    # 2. Setup Accounts
    response = client.post("/api/account-groups", json={"name": "Bank Accounts"})
    group_id = response.json()["id"]

    response = client.post(
        "/api/bank-accounts",
        json={"bank_account_group_id": group_id, "currency_id": test_user.base_currency_id, "name": "PLN Acc"},
    )
    pln_acc_id = response.json()["id"]

    response = client.post(
        "/api/bank-accounts", json={"bank_account_group_id": group_id, "currency_id": usd_id, "name": "USD Acc"}
    )
    usd_acc_id = response.json()["id"]

    # 3. Income to USD Acc
    response = client.post("/api/income-categories", json={"name": "Freelance"})
    cat_id = response.json()["id"]

    client.post(
        "/api/incomes",
        json={
            "bank_account_id": usd_acc_id,
            "income_category_id": cat_id,
            "transaction_currency_id": usd_id,
            "amount_in_transaction_currency": "100.00",
            "amount_in_bank_account_currency": "100.00",
            "income_date": "2024-03-01T10:00:00Z",
        },
    )

    # Verify USD balance
    response = client.get(f"/api/bank-accounts/{usd_acc_id}")
    assert Decimal(response.json()["balance"]) == Decimal("100.00")
    # 100 USD * 4.0 = 400 PLN
    assert Decimal(response.json()["balance_in_user_currency"]) == Decimal("400.00")

    # 4. Transfer USD -> PLN
    client.post(
        "/api/transfers",
        json={
            "from_account_id": usd_acc_id,
            "to_account_id": pln_acc_id,
            "amount_in_source_currency": "50.00",
            "amount_in_destination_currency": "200.00",
            "transfer_date": "2024-03-02T10:00:00Z",
        },
    )

    # Verify balances
    response = client.get(f"/api/bank-accounts/{usd_acc_id}")
    assert Decimal(response.json()["balance"]) == Decimal("50.00")

    response = client.get(f"/api/bank-accounts/{pln_acc_id}")
    assert Decimal(response.json()["balance"]) == Decimal("200.00")

    # 5. Mixed Currency Expense from PLN Acc
    response = client.post("/api/shops", json={"name": "Amazon"})
    shop_id = response.json()["id"]

    # Buy something in USD, pay from PLN account
    response = client.post(
        "/api/expenses",
        json={"shop_id": shop_id, "transaction_currency_id": usd_id, "expense_date": "2024-03-03T10:00:00Z"},
    )
    expense_id = response.json()["id"]

    # Split: 10 USD item, cost 42 PLN (bad rate at amazon)
    client.post(
        f"/api/expenses/{expense_id}/payment-splits",
        json={
            "bank_account_id": pln_acc_id,
            "amount_in_transaction_currency": "10.00",
            "amount_in_bank_account_currency": "42.00",
        },
    )

    # Verify PLN balance: 200 - 42 = 158
    response = client.get(f"/api/bank-accounts/{pln_acc_id}")
    assert Decimal(response.json()["balance"]) == Decimal("158.00")

    # Verify total user balance
    # USD Acc: 50 USD = 200 PLN
    # PLN Acc: 158 PLN
    # Total: 358 PLN
    # We don't have a total endpoint yet in the provided code snippets but we can check the accounts individually.

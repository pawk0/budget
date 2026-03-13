import pytest
from decimal import Decimal
from fastapi import status

from backend.app.models import Currency, BankAccount, AccountGroup, Income, IncomeCategory, Shop, Expense


@pytest.mark.parametrize("currency_data,expected_status", [
    # Valid cases
    ({
         "name": "US Dollar",
         "iso_code": "USD",
         "exchange_rate": "1.00000000",
         "is_custom": False
     }, status.HTTP_201_CREATED),
    ({
         "name": "A" * 30,  # Max length
         "iso_code": "MAX",
         "exchange_rate": "1234567.12345678"  # Max decimal places
     }, status.HTTP_201_CREATED),
    ({
         "name": "Tokens",
         "iso_code": "TOK",
         "exchange_rate": "1250",
         "is_custom": True
     }, status.HTTP_201_CREATED),

    # Invalid cases
    ({"name": "EU", "iso_code": "EUR"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": "A" * 31, "iso_code": "LNG"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"iso_code": "GBP", "exchange_rate": "0"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": "Test", "iso_code": "123"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": "Test", "iso_code": "usd"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
])
def test_create_currency(client, test_user, currency_data, expected_status):
    response = client.post("/api/currencies", json=currency_data)
    assert response.status_code == expected_status

    if expected_status == status.HTTP_201_CREATED:
        data = response.json()
        assert data["name"] == currency_data["name"]
        assert data["iso_code"] == currency_data.get("iso_code", "PLN")
        assert Decimal(data["exchange_rate"]) == Decimal(currency_data.get("exchange_rate", Decimal("1.0")))
        assert data["is_custom"] == currency_data.get("is_custom", False)
        assert data["user_id"] == test_user.id
        assert "id" in data
        assert "updated_at" in data


def test_create_duplicate_currency(client, test_user):
    currency_data = {
        "name": "Euro",
        "iso_code": "EUR",
        "exchange_rate": "4.50000000"
    }

    # First creation
    response = client.post("/api/currencies", json=currency_data)
    assert response.status_code == status.HTTP_201_CREATED

    # Second creation
    response = client.post("/api/currencies", json=currency_data)
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "already exists" in response.json()["detail"]


@pytest.mark.parametrize("update_data,expected_status", [
    # Valid updates
    ({"name": "Updated Name"}, status.HTTP_200_OK),
    ({"iso_code": "UPD"}, status.HTTP_200_OK),
    ({"exchange_rate": "5.12345678"}, status.HTTP_200_OK),
    ({"is_custom": True}, status.HTTP_200_OK),

    # Invalid updates
    ({"name": "A"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"iso_code": "UP"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"exchange_rate": "0"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
])
def test_update_currency(client, test_user, session, update_data,
                         expected_status):
    # Create test currency
    currency = Currency(
        name="Test Currency",
        iso_code="DEP",
        exchange_rate=Decimal("1.1"),
        user_id=test_user.id
    )
    session.add(currency)
    session.flush()

    response = client.patch(f"/api/currencies/{currency.id}", json=update_data)
    assert response.status_code == expected_status

    if expected_status == status.HTTP_200_OK:
        updated = response.json()
        for key in update_data:
            if key == "exchange_rate":
                assert Decimal(updated[key]) == Decimal(update_data[key])
            else:
                assert updated[key] == update_data[key]


def test_update_base_currency_constraint(client, test_user, session):
    base_currency: Currency = test_user.base_currency

    # Try changing exchange rate
    response = client.patch(
        f"/api/currencies/{base_currency.id}",
        json={"exchange_rate": "2.00000000"}
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "must remain 1.0" in response.json()["detail"]


def test_delete_currency(client, test_user, session):
    # Create currency without dependencies
    currency_data = {
        "name": "Delete Test",
        "iso_code": "DEL",
        "exchange_rate": "1.00000000"
    }
    response = client.post("/api/currencies", json=currency_data)
    currency_id = response.json()["id"]

    # Delete currency
    response = client.delete(f"/api/currencies/{currency_id}")
    assert response.status_code == status.HTTP_204_NO_CONTENT

    # Verify deletion
    response = client.get(f"/api/currencies/{currency_id}")
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_delete_protected_currency(client, test_user, session):
    # Get base currency
    base_currency = test_user.base_currency

    # Try deleting base currency
    response = client.delete(f"/api/currencies/{base_currency.id}")
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "base currency" in response.json()["detail"]


def test_currency_with_dependencies(client, test_user, session):
    # Create currency
    currency = Currency(
        name="With Dependencies",
        iso_code="DEP",
        exchange_rate=Decimal(1.0),
        user_id=test_user.id
    )
    session.add(currency)
    session.flush()

    # Create linked bank account and its Account Group
    ag = AccountGroup(
        user_id=test_user.id,
        name="Account Group",
    )
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Test Account",
        currency_id=currency.id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.commit()

    # Attempt deletion
    response = client.delete(f"/api/currencies/{currency.id}")
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "associated bank accounts" in response.json()["detail"]


def test_delete_currency_with_income_api(client, test_user, session):
    # Create currency
    currency = Currency(
        name="Income Currency",
        iso_code="INC",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id
    )
    session.add(currency)
    session.flush()

    # Setup for income
    ag = AccountGroup(user_id=test_user.id, name="Income Group")
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Income Account",
        currency_id=test_user.base_currency_id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.flush()

    ic = IncomeCategory(user_id=test_user.id, name="Income Category")
    session.add(ic)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=ic.id,
        transaction_currency_id=currency.id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00")
    )
    session.add(income)
    session.commit()

    # Attempt deletion
    response = client.delete(f"/api/currencies/{currency.id}")
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "associated income transactions" in response.json()["detail"]


def test_delete_currency_with_expense_api(client, test_user, session):
    # Create currency
    currency = Currency(
        name="Expense Currency",
        iso_code="EXP",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id
    )
    session.add(currency)
    session.flush()

    # Setup for expense
    shop = Shop(user_id=test_user.id, name="Test Shop")
    session.add(shop)
    session.flush()

    expense = Expense(
        user_id=test_user.id,
        shop_id=shop.id,
        transaction_currency_id=currency.id
    )
    session.add(expense)
    session.commit()

    # Attempt deletion
    response = client.delete(f"/api/currencies/{currency.id}")
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "associated expense transactions" in response.json()["detail"]


def test_get_currencies(client, test_user):
    response = client.get("/api/currencies")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()

    # Verify default currency exists
    assert len(data) >= 1
    assert any(c["iso_code"] == "PLN" for c in data)

    # Verify response structure
    currency = data[0]
    assert set(currency.keys()) == {
        "id", "user_id", "name", "iso_code",
        "exchange_rate", "is_custom", "updated_at"
    }


def test_get_single_currency(client, test_user):
    # Get existing currency
    response = client.get("/api/currencies")
    currency_id = response.json()[0]["id"]

    response = client.get(f"/api/currencies/{currency_id}")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["id"] == currency_id
    assert "exchange_rate" in data


def test_get_nonexistent_currency(client):
    response = client.get("/api/currencies/9999")
    assert response.status_code == status.HTTP_404_NOT_FOUND

def test_update_currency_with_income_api(client, test_user, session):
    # Create non-custom currency
    currency = Currency(
        name="Income Currency Update API",
        iso_code="INC",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id,
        is_custom=False
    )
    session.add(currency)
    session.flush()

    # Setup for income
    ag = AccountGroup(user_id=test_user.id, name="Income Group Update API")
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Income Account Update API",
        currency_id=test_user.base_currency_id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.flush()

    ic = IncomeCategory(user_id=test_user.id, name="Income Category Update API")
    session.add(ic)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=ic.id,
        transaction_currency_id=currency.id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00")
    )
    session.add(income)
    session.commit()

    # Attempt update
    response = client.patch(f"/api/currencies/{currency.id}", json={"name": "Updated Name INC"})
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "Currency cannot be modified" in response.json()["detail"]


def test_update_currency_with_expense_api(client, test_user, session):
    # Create non-custom currency
    currency = Currency(
        name="Expense Currency Update API",
        iso_code="EXP",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id,
        is_custom=False
    )
    session.add(currency)
    session.flush()

    # Setup for expense
    shop = Shop(user_id=test_user.id, name="Test Shop Update API")
    session.add(shop)
    session.flush()

    expense = Expense(
        user_id=test_user.id,
        shop_id=shop.id,
        transaction_currency_id=currency.id
    )
    session.add(expense)
    session.commit()

    # Attempt update
    response = client.patch(f"/api/currencies/{currency.id}", json={"name": "Updated Name EXP"})
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "Currency cannot be modified" in response.json()["detail"]


def test_update_currency_with_bank_account_api(client, test_user, session):
    # Create non-custom currency
    currency = Currency(
        name="Bank Account Currency Update API",
        iso_code="BKA",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id,
        is_custom=False
    )
    session.add(currency)
    session.flush()

    # Setup for bank account
    ag = AccountGroup(user_id=test_user.id, name="Bank Account Group Update API")
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Test Account Update API",
        currency_id=currency.id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.commit()

    # Attempt update
    response = client.patch(f"/api/currencies/{currency.id}", json={"name": "Updated Name BKA"})
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "Currency cannot be modified" in response.json()["detail"]


def test_update_custom_currency_with_transactions_api(client, test_user, session):
    # Create custom currency
    currency = Currency(
        name="Custom Currency Update API",
        iso_code="CUS",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id,
        is_custom=True
    )
    session.add(currency)
    session.flush()

    # Setup for income (to link the currency)
    ag = AccountGroup(user_id=test_user.id, name="Custom Income Group API")
    session.add(ag)
    session.flush()

    account = BankAccount(
        name="Custom Income Account API",
        currency_id=test_user.base_currency_id,
        user_id=test_user.id,
        bank_account_group_id=ag.id
    )
    session.add(account)
    session.flush()

    ic = IncomeCategory(user_id=test_user.id, name="Custom Income Category API")
    session.add(ic)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=ic.id,
        transaction_currency_id=currency.id,
        amount_in_transaction_currency=Decimal("100.00"),
        amount_in_bank_account_currency=Decimal("100.00")
    )
    session.add(income)
    session.commit()

    # Attempt update (should succeed since is_custom=True)
    response = client.patch(f"/api/currencies/{currency.id}", json={"name": "Updated Custom Name"})
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["name"] == "Updated Custom Name"

def test_currency_authentication(client):
    # Test all endpoints without authentication
    client.headers = {}

    endpoints = [
        ("GET", "/api/currencies"),
        ("GET", "/api/currencies/1"),
        ("POST", "/api/currencies"),
        ("PATCH", "/api/currencies/1"),
        ("DELETE", "/api/currencies/1")
    ]

    for method, url in endpoints:
        response = client.request(method, url)
        assert response.status_code == status.HTTP_401_UNAUTHORIZED

def test_update_currency_rates_api(client, test_user, session):
    from sqlmodel import select

    # Setup: ensure we have a standard currency and a custom currency
    standard_currency = Currency(
        name="Euro",
        iso_code="EUR",
        exchange_rate=Decimal("4.3"),
        user_id=test_user.id,
        is_custom=False
    )
    custom_currency = Currency(
        name="Custom Token",
        iso_code="TOK",
        exchange_rate=Decimal("100.0"),
        user_id=test_user.id,
        is_custom=True
    )
    session.add(standard_currency)
    session.add(custom_currency)
    session.commit()

    base_currency = test_user.base_currency

    update_payload = {
        "updates": [
            {"iso_code": "EUR", "exchange_rate": "4.5"},
            {"iso_code": "TOK", "exchange_rate": "150.0"},
            {"iso_code": base_currency.iso_code, "exchange_rate": "2.0"},
            {"iso_code": "NON", "exchange_rate": "1.0"} # Non-existent
        ]
    }

    response = client.post("/api/currencies/update-rates", json=update_payload)
    assert response.status_code == status.HTTP_200_OK

    updated_data = response.json()
    # Should only return the updated standard currency
    assert len(updated_data) == 1
    assert updated_data[0]["iso_code"] == "EUR"
    assert Decimal(updated_data[0]["exchange_rate"]) == Decimal("4.5")

    # Verify in DB
    session.expire_all()

    # EUR should be updated
    statement = select(Currency).where(Currency.iso_code == "EUR", Currency.user_id == test_user.id)
    eur = session.exec(statement).one()
    assert eur.exchange_rate == Decimal("4.5")

    # TOK should NOT be updated
    statement = select(Currency).where(Currency.iso_code == "TOK", Currency.user_id == test_user.id)
    tok = session.exec(statement).one()
    assert tok.exchange_rate == Decimal("100.0")

    # Base currency should NOT be updated
    statement = select(Currency).where(Currency.id == base_currency.id)
    base = session.exec(statement).one()
    assert base.exchange_rate == Decimal("1.0")

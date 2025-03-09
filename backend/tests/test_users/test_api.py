import pytest
from fastapi import status
from sqlmodel import Session, select
from decimal import Decimal, ROUND_HALF_UP

from backend.app.models import User, Currency


@pytest.mark.parametrize("user_data, expected_status", [
    # Valid cases (including mixed case)
    ({"login": "NewUser", "password": "ValidPass123"}, status.HTTP_201_CREATED),
    ({"login": "UPPERCASE", "password": "a" * 255}, status.HTTP_201_CREATED),
    ({"login": "a" * 50, "password": "ValidPass123"}, status.HTTP_201_CREATED),  # Max length

    # Invalid cases
    ({"login": "us", "password": "ValidPass123"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"login": "a" * 51, "password": "ValidPass123"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"login": "valid@user", "password": "ValidPass123"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"login": "validuser", "password": "shor"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({}, status.HTTP_422_UNPROCESSABLE_ENTITY),
])
def test_create_user(client, session: Session, user_data, expected_status):
    response = client.post("/api/users/", json=user_data)
    assert response.status_code == expected_status

    if expected_status == status.HTTP_201_CREATED:
        # Verify lowercase conversion and user creation
        expected_login = user_data["login"].lower()
        user = session.exec(
            select(User).where(User.login == expected_login)
        ).first()
        assert user is not None
        assert user.login == expected_login

        # Verify default currency creation
        currency = session.exec(
            select(Currency).where(Currency.user_id == user.id)
        ).first()
        assert currency.iso_code == "PLN"


@pytest.mark.parametrize("duplicate_login", [
    "testuser",  # Exact match
    "TESTUSER",  # Uppercase
    "TestUser",  # Mixed case
])
def test_create_duplicate_user(client, duplicate_login):
    client.post("/api/users/", json={
        "login": "testuser",
        "password": "anypassword"
    })

    response = client.post("/api/users/", json={
        "login": duplicate_login,
        "password": "anypassword"
    })
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "already registered" in response.json()["detail"]


def test_get_current_user_authenticated(client, test_user):
    response = client.get("/api/users/me")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["login"] == test_user.login
    assert "password_hash" not in data
    assert data["base_currency_id"] is not None


def test_get_current_user_unauthenticated(client):
    client.headers = {}
    response = client.get("/api/users/me")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.parametrize("update_data, expected_status", [
    # Valid updates with case conversion
    ({"login": "NewLogin"}, status.HTTP_200_OK),
    ({"login": "UPPERCASE"}, status.HTTP_200_OK),
    ({"password": "NewPass123"}, status.HTTP_200_OK),
    ({"login": "A" * 50}, status.HTTP_200_OK),  # Max length

    # Invalid updates
    ({"login": "a"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"password": "sho"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"login": "a" * 51}, status.HTTP_422_UNPROCESSABLE_ENTITY),
])
def test_update_current_user(client, test_user, session: Session, update_data, expected_status):
    user_old_hash = test_user.password_hash
    response = client.patch("/api/users/me", json=update_data)
    assert response.status_code == expected_status

    if expected_status == status.HTTP_200_OK:
        updated_user = session.get(User, test_user.id)
        for key, value in update_data.items():
            if key == "password":
                assert updated_user.password_hash != user_old_hash
            elif key == "login":
                # Verify lowercase conversion
                assert updated_user.login == value.lower()
            else:
                assert getattr(updated_user, key) == value


def test_update_base_currency(client, test_user, session: Session):
    # Create new valid currency
    new_currency = Currency(
        name="Euro",
        iso_code="EUR",
        exchange_rate=Decimal("4.5"),
        user_id=test_user.id,
        is_custom=False
    )
    session.add(new_currency)
    session.commit()

    response = client.patch("/api/users/me", json={"base_currency_id": new_currency.id})
    assert response.status_code == status.HTTP_200_OK

    updated_user = session.get(User, test_user.id)
    assert updated_user.base_currency_id == new_currency.id

    # Verify exchange rates updated
    currencies = session.exec(select(Currency)).all()
    for currency in currencies:
        if currency.id == new_currency.id:
            assert currency.exchange_rate == Decimal("1.0")
        else:
            assert currency.exchange_rate == (Decimal("1.0") / Decimal("4.5")).quantize(
                Decimal("0.00000000"),
                rounding=ROUND_HALF_UP
            )


def test_update_to_invalid_currency(client, test_user, session: Session):
    # Create invalid currency (custom)
    custom_currency = Currency(
        name="Custom",
        iso_code="CST",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id,
        is_custom=True
    )
    session.add(custom_currency)
    session.commit()

    response = client.patch("/api/users/me", json={"base_currency_id": custom_currency.id})
    assert response.status_code == status.HTTP_404_NOT_FOUND
    assert "Custom currency" in response.json()["detail"]


def test_update_to_nonexistent_currency(client, test_user):
    response = client.patch("/api/users/me", json={"base_currency_id": 9999})
    assert response.status_code == status.HTTP_404_NOT_FOUND
    assert "Currency not found" in response.json()["detail"]


def test_user_response_structure(client, test_user):
    response = client.get("/api/users/me")
    data = response.json()

    assert set(data.keys()) == {"id", "login", "base_currency_id"}
    assert isinstance(data["id"], int)
    assert isinstance(data["login"], str)
    assert isinstance(data["base_currency_id"], int)


def test_user_response_case_consistency(client, session):
    # Create new user with mixed case login
    create_response = client.post(
        "/api/users/",
        json={"login": "MixedCaseUser", "password": "password"}
    )
    assert create_response.status_code == status.HTTP_201_CREATED
    created_login = create_response.json()["login"]  # Will be lowercase

    # Get new access token for the created user
    from backend.app.security import create_access_token
    access_token = create_access_token(data={"sub": created_login})

    # Update client authentication
    client.headers = {"Authorization": f"Bearer {access_token}"}

    # Verify response shows lowercase login
    response = client.get("/api/users/me")
    data = response.json()
    assert data["login"] == "mixedcaseuser"

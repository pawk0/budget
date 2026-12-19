"""Registration and the signed-in user's own account (`/api/users/me`)."""

from collections.abc import Mapping
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.crud.users import (
    DEFAULT_INCOME_CATEGORIES,
    DEFAULT_LIABILITY_CATEGORIES,
    DEFAULT_PRODUCT_CATEGORIES,
)
from backend.app.models.currency import Currency
from backend.app.models.user import User
from backend.tests.conftest import TEST_USER_LOGIN, TEST_USER_PASSWORD, Factory, sign_in


def login(client: TestClient, username: str, password: str) -> int:
    return client.post("/api/auth/login", data={"username": username, "password": password}).status_code


def test_register_lowercases_login_and_creates_base_currency(client: TestClient, session: Session):
    client.headers.pop("Authorization")  # registration is open

    response = client.post("/api/users", json={"login": "NewUser", "password": "ValidPass123"})

    assert response.status_code == 201
    user = session.get_one(User, response.json()["id"])
    assert user.login == "newuser"
    assert user.password_hash != "ValidPass123"
    base = session.get_one(Currency, user.base_currency_id)
    assert (base.iso_code, base.user_id) == ("PLN", user.id)
    assert login(client, "newuser", "ValidPass123") == 200


def category_tree(categories: list[dict[str, Any]]) -> dict[str, set[str]]:
    """Each top-level category's name, mapped to its subcategories' names."""
    return {
        category["name"]: {sub["name"] for sub in categories if sub["parent_id"] == category["id"]}
        for category in categories
        if category["parent_id"] is None
    }


def as_sets(tree: Mapping[str, tuple[str, ...]]) -> dict[str, set[str]]:
    return {name: set(subs) for name, subs in tree.items()}


def test_register_gives_each_user_the_default_categories(client: TestClient):
    client.headers.pop("Authorization")
    for login_name in ("first", "second"):  # the names are unique per user only
        assert client.post("/api/users", json={"login": login_name, "password": "ValidPass123"}).status_code == 201

    for login_name in ("first", "second"):
        browser = sign_in(login_name, "ValidPass123")
        assert category_tree(browser.get("/api/income-categories").json()) == as_sets(DEFAULT_INCOME_CATEGORIES)
        assert category_tree(browser.get("/api/product-categories").json()) == as_sets(DEFAULT_PRODUCT_CATEGORIES)
        liability = browser.get("/api/liability-categories").json()
        assert {category["name"] for category in liability} == set(DEFAULT_LIABILITY_CATEGORIES)


@pytest.mark.parametrize("taken", [TEST_USER_LOGIN, TEST_USER_LOGIN.upper(), "TestUser"])
def test_register_refuses_taken_login_in_any_case(client: TestClient, taken: str):
    response = client.post("/api/users", json={"login": taken, "password": "anypassword"})
    assert response.status_code == 400
    assert "already registered" in response.json()["detail"]


def test_me(client: TestClient, test_user: User):
    response = client.get("/api/users/me")
    assert response.status_code == 200
    assert response.json() == {
        "id": test_user.id,
        "login": TEST_USER_LOGIN,
        "base_currency_id": test_user.base_currency_id,
    }


@pytest.mark.parametrize(("method", "path"), [("GET", ""), ("PATCH", ""), ("POST", "/password")])
def test_me_requires_authentication(client: TestClient, method: str, path: str):
    client.headers.pop("Authorization")
    assert client.request(method, f"/api/users/me{path}", json={}).status_code == 401


def test_change_login(client: TestClient):
    response = client.patch("/api/users/me", json={"login": "NewLogin"})
    assert response.status_code == 200
    assert response.json()["login"] == "newlogin"
    assert login(client, "newlogin", TEST_USER_PASSWORD) == 200


def test_change_login_to_own_is_allowed_and_to_taken_refused(client: TestClient, other_user: User):
    assert client.patch("/api/users/me", json={"login": TEST_USER_LOGIN}).status_code == 200

    response = client.patch("/api/users/me", json={"login": other_user.login.upper()})
    assert response.status_code == 400
    assert "already registered" in response.json()["detail"]


def change_password(client: TestClient, current: str, new: str) -> int:
    return client.post("/api/users/me/password", json={"current_password": current, "new_password": new}).status_code


def test_change_password(client: TestClient):
    assert change_password(client, TEST_USER_PASSWORD, "newpassword123") == 204
    assert login(client, TEST_USER_LOGIN, "newpassword123") == 200
    assert login(client, TEST_USER_LOGIN, TEST_USER_PASSWORD) == 401


def test_change_password_needs_the_current_one(client: TestClient):
    """A stolen access token alone must not be enough to take over the account."""
    response = client.post(
        "/api/users/me/password", json={"current_password": "wrong", "new_password": "newpassword123"}
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Current password is incorrect"
    assert login(client, TEST_USER_LOGIN, TEST_USER_PASSWORD) == 200
    assert login(client, TEST_USER_LOGIN, "newpassword123") == 401


def test_change_password_checks_the_new_one(client: TestClient):
    assert change_password(client, TEST_USER_PASSWORD, "abc") == 422
    assert login(client, TEST_USER_LOGIN, TEST_USER_PASSWORD) == 200


def test_change_password_signs_out_other_sessions_only(client: TestClient):
    """Whoever holds another session, such as a stolen token, is signed out; the user who changed it is not."""
    elsewhere = sign_in()

    assert change_password(client, TEST_USER_PASSWORD, "newpassword123") == 204

    assert client.get("/api/users/me").status_code == 200
    assert elsewhere.get("/api/users/me").status_code == 401
    assert elsewhere.post("/api/auth/refresh").status_code == 401


def test_patch_me_does_not_change_the_password(client: TestClient):
    assert client.patch("/api/users/me", json={"password": "newpassword123"}).status_code == 200
    assert login(client, TEST_USER_LOGIN, TEST_USER_PASSWORD) == 200
    assert login(client, TEST_USER_LOGIN, "newpassword123") == 401


def test_change_base_currency_rescales_rates(client: TestClient, session: Session, make: Factory, test_user: User):
    old_base_id = test_user.base_currency_id
    euro = make.currency("EUR", rate="4.5")
    dollar = make.currency("USD", rate="4.0")
    session.commit()

    response = client.patch("/api/users/me", json={"base_currency_id": euro.id})

    assert response.status_code == 200
    assert response.json()["base_currency_id"] == euro.id
    session.expire_all()
    rates = {c.id: c.exchange_rate for c in session.scalars(select(Currency).where(Currency.user_id == test_user.id))}
    # Rates are now in euros: 1 PLN = 1/4.5 EUR, 1 USD = 4.0/4.5 EUR.
    assert rates == {
        euro.id: Decimal(1),
        old_base_id: Decimal("0.22222222"),
        dollar.id: Decimal("0.88888889"),
    }


def test_change_base_currency_leaves_other_users_rates(
    client: TestClient, session: Session, make: Factory, make_other: Factory
):
    theirs = make_other.currency("USD", rate="4.0")
    euro = make.currency("EUR", rate="4.5")
    session.commit()

    assert client.patch("/api/users/me", json={"base_currency_id": euro.id}).status_code == 200
    session.refresh(theirs)
    assert theirs.exchange_rate == Decimal("4.0")


def test_custom_currency_cannot_be_base(client: TestClient, session: Session, make: Factory):
    token = make.currency("TOK", is_custom=True)
    session.commit()

    response = client.patch("/api/users/me", json={"base_currency_id": token.id})
    assert response.status_code == 400
    assert "Custom currency" in response.json()["detail"]


def test_base_currency_must_be_own(client: TestClient, session: Session, make_other: Factory):
    theirs = make_other.currency()
    session.commit()

    for currency_id in (9999, theirs.id):
        response = client.patch("/api/users/me", json={"base_currency_id": currency_id})
        assert response.status_code == 404
        assert "Currency not found" in response.json()["detail"]

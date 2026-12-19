"""Creating an expense with its items and payment splits in one request, reading them nested in the expense, and
replacing them, with its tags, in one PATCH."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.tests.conftest import Factory

DATE = "2026-03-15T12:00:00Z"


def item(product_id: int, quantity: str = "2", unit_price: str = "3.50") -> dict[str, Any]:
    return {"product_id": product_id, "quantity": quantity, "unit_price": unit_price}


def split(bank_account_id: int, amount: str = "7.00") -> dict[str, Any]:
    return {
        "bank_account_id": bank_account_id,
        "amount_in_transaction_currency": amount,
        "amount_in_bank_account_currency": amount,
    }


def expense_body(make: Factory, **fields: Any) -> dict[str, Any]:
    assert make.user.base_currency_id is not None
    base = {"shop_id": make.shop().id, "transaction_currency_id": make.user.base_currency_id, "expense_date": DATE}
    return {**base, **fields}


def expense_count(client: TestClient) -> int:
    return client.get("/api/expenses").json()["total"]


def test_expense_is_created_with_its_items_and_splits(client: TestClient, make: Factory) -> None:
    milk, bread = make.product(), make.product()
    card, cash = make.account(), make.account()
    body = expense_body(
        make,
        items=[item(milk.id, "2", "3.50"), item(bread.id, "1", "4.20")],
        payment_splits=[split(card.id, "10.00"), split(cash.id, "1.20")],
    )

    response = client.post("/api/expenses", json=body)
    assert response.status_code == 201, response.json()
    created = response.json()
    assert [(row["product_id"], row["total_price"]) for row in created["items"]] == [
        (milk.id, "7.00"),
        (bread.id, "4.20"),
    ]
    assert [(row["bank_account_id"], row["amount_in_user_currency"]) for row in created["payment_splits"]] == [
        (card.id, "10.00"),
        (cash.id, "1.20"),
    ]
    assert all(row["expense_id"] == created["id"] for row in created["items"] + created["payment_splits"])
    assert (created["items_total"], created["amount_paid"]) == ("11.20", "11.20")

    # The same rows through the expense, the expense list and the items' and splits' own routes.
    assert client.get(f"/api/expenses/{created['id']}").json() == created
    assert client.get("/api/expenses").json()["items"] == [created]
    assert client.get(f"/api/expenses/{created['id']}/items").json() == created["items"]
    assert client.get(f"/api/expenses/{created['id']}/payment-splits").json() == created["payment_splits"]


def test_items_and_splits_can_be_left_out(client: TestClient, make: Factory) -> None:
    response = client.post("/api/expenses", json=expense_body(make))
    assert response.status_code == 201, response.json()
    assert (response.json()["items"], response.json()["payment_splits"]) == ([], [])


def test_nested_rows_follow_later_changes(client: TestClient, make: Factory) -> None:
    created = client.post("/api/expenses", json=expense_body(make, items=[item(make.product().id)])).json()
    added = client.post(f"/api/expenses/{created['id']}/payment-splits", json=split(make.account().id)).json()
    client.delete(f"/api/expenses/{created['id']}/items/{created['items'][0]['id']}")

    expense = client.get(f"/api/expenses/{created['id']}").json()
    assert (expense["items"], expense["payment_splits"]) == ([], [added])


@pytest.mark.parametrize("part", ["items", "payment_splits"])
def test_a_bad_reference_stores_nothing(client: TestClient, make: Factory, make_other: Factory, part: str) -> None:
    # One valid row next to one that refers to another user's product or account.
    if part == "items":
        rows = [item(make.product().id), item(make_other.product().id)]
        message = "Invalid product"
    else:
        rows = [split(make.account().id), split(make_other.account().id)]
        message = "Invalid bank account"

    response = client.post("/api/expenses", json=expense_body(make, **{part: rows}))
    assert response.status_code == 400
    assert response.json()["detail"] == message
    assert expense_count(client) == 0


@pytest.mark.parametrize("part", ["items", "payment_splits"])
def test_a_product_or_account_can_come_only_once(client: TestClient, make: Factory, part: str) -> None:
    if part == "items":
        product_id = make.product().id
        rows = [item(product_id), item(product_id, quantity="1")]
    else:
        account_id = make.account().id
        rows = [split(account_id), split(account_id, amount="1.00")]

    response = client.post("/api/expenses", json=expense_body(make, **{part: rows}))
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", part]
    assert expense_count(client) == 0


def test_items_are_in_the_expense_currency(client: TestClient, make: Factory) -> None:
    eur = make.currency("EUR", rate="4")
    body = expense_body(make, transaction_currency_id=eur.id, items=[item(make.product().id, "1", "2.50")])

    created = client.post("/api/expenses", json=body).json()
    assert (created["items"][0]["unit_price"], created["items"][0]["unit_price_in_user_currency"]) == ("2.50", "10.00")


def test_an_update_replaces_the_lists_it_sends(client: TestClient, make: Factory) -> None:
    milk, bread, eggs = make.product(), make.product(), make.product()
    card, cash = make.account(), make.account()
    holiday, food = make.tag(), make.tag()
    body = expense_body(
        make,
        tag_ids=[holiday.id],
        items=[item(milk.id, "2", "3.50"), item(bread.id, "1", "4.20")],
        payment_splits=[split(card.id, "11.20")],
    )
    created = client.post("/api/expenses", json=body).json()

    # Milk stays, with another quantity, bread goes and eggs come; one account pays for the other.
    response = client.patch(
        f"/api/expenses/{created['id']}",
        json={
            "note": "Corrected",
            "tag_ids": [food.id],
            "items": [item(milk.id, "3", "3.50"), item(eggs.id, "1", "9.99")],
            "payment_splits": [split(cash.id, "20.49")],
        },
    )
    assert response.status_code == 200, response.json()
    updated = response.json()
    assert (updated["note"], updated["tag_ids"]) == ("Corrected", [food.id])
    assert [(row["product_id"], row["total_price"]) for row in updated["items"]] == [
        (milk.id, "10.50"),
        (eggs.id, "9.99"),
    ]
    assert [row["bank_account_id"] for row in updated["payment_splits"]] == [cash.id]
    assert (updated["items_total"], updated["amount_paid"]) == ("20.49", "20.49")
    assert client.get(f"/api/expenses/{created['id']}").json() == updated

    # A list left out stays as it is.
    kept = client.patch(f"/api/expenses/{created['id']}", json={"note": "Again"}).json()
    assert (kept["tag_ids"], kept["items"], kept["payment_splits"]) == (
        updated["tag_ids"],
        updated["items"],
        updated["payment_splits"],
    )


@pytest.mark.parametrize("part", ["items", "payment_splits", "tag_ids"])
def test_a_list_cannot_be_null(client: TestClient, make: Factory, part: str) -> None:
    expense = make.expense()
    response = client.patch(f"/api/expenses/{expense.id}", json={part: None})
    assert response.status_code == 422


@pytest.mark.parametrize("part", ["items", "payment_splits"])
def test_an_update_with_a_bad_reference_changes_nothing(
    client: TestClient, make: Factory, make_other: Factory, part: str
) -> None:
    created = client.post(
        "/api/expenses",
        json=expense_body(make, items=[item(make.product().id)], payment_splits=[split(make.account().id)]),
    ).json()
    rows = [item(make_other.product().id)] if part == "items" else [split(make_other.account().id)]

    response = client.patch(f"/api/expenses/{created['id']}", json={"note": "Changed", part: rows})
    assert response.status_code == 400
    assert client.get(f"/api/expenses/{created['id']}").json() == created


def test_an_update_lists_a_product_or_account_once(client: TestClient, make: Factory) -> None:
    expense = make.expense()
    product_id = make.product().id

    response = client.patch(
        f"/api/expenses/{expense.id}", json={"items": [item(product_id), item(product_id, quantity="1")]}
    )
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "items"]

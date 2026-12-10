"""An expense's items and payment splits, nested under `/api/expenses/{id}/...`.

The expense itself is covered by test_resources.py. Items and splits share their behaviour, so each test runs for both:
`Child` describes one kind. An expense may list each product once and be paid from each bank account once.
"""

from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from backend.app.models.expense import ExpenseItem, ExpensePaymentSplit
from backend.tests.conftest import Factory


@dataclass(frozen=True)
class Child:
    path: str
    create: Callable[[Factory], dict[str, Any]]
    update: dict[str, Any]
    ref: str  # The field naming the product or bank account; unique within an expense.

    def __str__(self) -> str:
        return self.path


CHILDREN = [
    Child(
        "items",
        lambda f: {"product_id": f.product().id, "quantity": "2.0", "unit_price": "10.00"},
        {"quantity": "5.0"},
        "product_id",
    ),
    Child(
        "payment-splits",
        lambda f: {
            "bank_account_id": f.account().id,
            "amount_in_transaction_currency": "20.00",
            "amount_in_bank_account_currency": "20.00",
        },
        {"amount_in_transaction_currency": "30.00"},
        "bank_account_id",
    ),
]

pytestmark = pytest.mark.parametrize("child", CHILDREN, ids=str)


def children_url(expense_id: int, child: Child) -> str:
    return f"/api/expenses/{expense_id}/{child.path}"


def post(client: TestClient, expense_id: int, child: Child, body: dict[str, Any]) -> dict[str, Any]:
    response = client.post(children_url(expense_id, child), json=body)
    assert response.status_code == 201, response.json()
    return response.json()


def test_lifecycle(client: TestClient, make: Factory, child: Child):
    expense = make.expense()
    body = child.create(make)
    created = post(client, expense.id, child, body)
    assert created["expense_id"] == expense.id
    assert created[child.ref] == body[child.ref]
    url = f"{children_url(expense.id, child)}/{created['id']}"

    assert client.get(url).json() == created
    assert client.get(children_url(expense.id, child)).json() == [created]

    response = client.patch(url, json=child.update)
    assert response.status_code == 200
    field, value = next(iter(child.update.items()))
    assert Decimal(response.json()[field]) == Decimal(value)

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404
    assert client.get(children_url(expense.id, child)).json() == []


def test_each_product_or_account_once_per_expense(client: TestClient, make: Factory, child: Child):
    expense = make.expense()
    body = child.create(make)
    post(client, expense.id, child, body)

    response = client.post(children_url(expense.id, child), json=body)
    assert response.status_code == 400
    assert "already" in response.json()["detail"]

    # The same product or account is fine in another expense, and on update only another row's value clashes.
    post(client, make.expense().id, child, body)
    other = post(client, expense.id, child, child.create(make))
    url = f"{children_url(expense.id, child)}/{other['id']}"
    assert client.patch(url, json={child.ref: body[child.ref]}).status_code == 400
    assert client.patch(url, json={child.ref: other[child.ref]}).status_code == 200


def test_database_keeps_each_product_or_account_once_per_expense(make: Factory, child: Child):
    expense = make.expense()
    duplicate: ExpenseItem | ExpensePaymentSplit
    if child.path == "items":
        item = make.expense_item(expense)
        duplicate = ExpenseItem(
            user_id=item.user_id,
            expense_id=expense.id,
            product_id=item.product_id,
            quantity=Decimal(1),
            unit_price=Decimal("1.00"),
        )
    else:
        split = make.payment_split(expense)
        duplicate = ExpensePaymentSplit(
            user_id=split.user_id,
            expense_id=expense.id,
            bank_account_id=split.bank_account_id,
            amount_in_transaction_currency=Decimal("1.00"),
            amount_in_bank_account_currency=Decimal("1.00"),
        )
    with pytest.raises(IntegrityError):
        make.add(duplicate)


def test_reference_must_be_own_existing_row(client: TestClient, make: Factory, make_other: Factory, child: Child):
    expense = make.expense()
    body = child.create(make)
    created = post(client, expense.id, child, body)
    url = f"{children_url(expense.id, child)}/{created['id']}"

    for bad in (child.create(make_other)[child.ref], 9999):
        for response in (
            client.post(children_url(expense.id, child), json={**body, child.ref: bad}),
            client.patch(url, json={child.ref: bad}),
        ):
            assert response.status_code == 400
            assert "Invalid" in response.json()["detail"]


def test_expense_must_be_own_existing_one(client: TestClient, make: Factory, make_other: Factory, child: Child):
    theirs = make_other.expense()
    for expense_id in (theirs.id, 9999):
        response = client.post(children_url(expense_id, child), json=child.create(make))
        assert response.status_code == 400
        assert "Invalid expense" in response.json()["detail"]
        assert client.get(children_url(expense_id, child)).json() == []


def test_other_users_rows_are_invisible(
    client: TestClient, other_client: TestClient, make_other: Factory, child: Child
):
    expense = make_other.expense()
    theirs = post(other_client, expense.id, child, child.create(make_other))
    url = f"{children_url(expense.id, child)}/{theirs['id']}"

    assert client.get(url).status_code == 404
    assert client.patch(url, json=child.update).status_code == 404
    assert client.delete(url).status_code == 404
    assert other_client.get(url).json() == theirs


def test_row_is_addressed_through_its_own_expense(client: TestClient, make: Factory, child: Child):
    expense, other_expense = make.expense(), make.expense()
    created = post(client, expense.id, child, child.create(make))
    assert client.get(f"{children_url(other_expense.id, child)}/{created['id']}").status_code == 404


@pytest.mark.parametrize("method", ["GET", "PATCH", "DELETE"])
def test_missing_is_not_found(client: TestClient, make: Factory, child: Child, method: str):
    url = f"{children_url(make.expense().id, child)}/9999"
    assert client.request(method, url, json=child.update if method == "PATCH" else None).status_code == 404


def test_patch_rejects_null(client: TestClient, make: Factory, child: Child):
    expense = make.expense()
    created = post(client, expense.id, child, child.create(make))
    url = f"{children_url(expense.id, child)}/{created['id']}"
    assert client.patch(url, json={child.ref: None}).status_code == 422


def test_deleted_with_expense(client: TestClient, make: Factory, child: Child):
    expense = make.expense()
    created = post(client, expense.id, child, child.create(make))

    assert client.delete(f"/api/expenses/{expense.id}").status_code == 204
    assert client.get(f"{children_url(expense.id, child)}/{created['id']}").status_code == 404


@pytest.mark.parametrize(
    ("method", "suffix"), [("GET", ""), ("POST", ""), ("GET", "/1"), ("PATCH", "/1"), ("DELETE", "/1")]
)
def test_requires_authentication(client: TestClient, child: Child, method: str, suffix: str):
    client.headers.pop("Authorization")
    assert client.request(method, children_url(1, child) + suffix, json={}).status_code == 401

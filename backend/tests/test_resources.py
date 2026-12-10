"""Behaviour every user-owned resource shares, checked once per resource through the HTTP API.

Each resource is described by a `Resource`: its URL, how to build a valid body for a new one (`create`, given a factory
for the owning user, so referenced rows belong to that user), and a valid PATCH body (`update`). Resource-specific rules
live in that resource's own test module.
"""

from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.tests.conftest import Factory

NOW = "2026-01-15T12:00:00+00:00"


@dataclass(frozen=True)
class Resource:
    path: str
    create: Callable[[Factory], dict[str, Any]]
    update: dict[str, Any]
    # Fields whose value must be unique per user. Updating another row to a taken value must also be refused.
    unique: tuple[str, ...] = ()

    def __str__(self) -> str:
        return self.path.removeprefix("/api/")


RESOURCES = [
    Resource("/api/account-groups", lambda _: {"name": "Savings", "note": "n"}, {"name": "Renamed"}, ("name",)),
    Resource(
        "/api/bank-accounts",
        lambda f: {"name": "Main", "bank_account_group_id": f.group().id, "currency_id": f.user.base_currency_id},
        {"name": "Renamed"},
        ("name",),
    ),
    Resource(
        "/api/currencies",
        lambda _: {"name": "Euro", "iso_code": "EUR", "exchange_rate": "4.30000000"},
        {"name": "Dollar", "iso_code": "USD"},
        ("name", "iso_code"),
    ),
    Resource("/api/shops", lambda _: {"name": "Grocer", "note": "n"}, {"name": "Renamed"}, ("name",)),
    Resource("/api/tags", lambda _: {"name": "Holiday"}, {"name": "Renamed"}, ("name",)),
    Resource("/api/income-categories", lambda _: {"name": "Salary"}, {"name": "Renamed"}, ("name",)),
    Resource("/api/product-categories", lambda _: {"name": "Food"}, {"name": "Renamed"}, ("name",)),
    Resource("/api/liability-categories", lambda _: {"name": "Loans"}, {"name": "Renamed"}, ("name",)),
    Resource(
        "/api/products",
        lambda f: {"name": "Milk", "barcode": None, "product_category_id": f.product_category().id, "unit": "L"},
        {"name": "Renamed"},
        ("name",),
    ),
    Resource(
        "/api/incomes",
        lambda f: {
            "bank_account_id": f.account().id,
            "income_category_id": f.income_category().id,
            "transaction_currency_id": f.user.base_currency_id,
            "amount_in_transaction_currency": "200.00",
            "amount_in_bank_account_currency": "200.00",
            "income_date": NOW,
        },
        {"amount_in_transaction_currency": "250.00"},
    ),
    Resource(
        "/api/transfers",
        lambda f: {
            "from_account_id": f.account().id,
            "to_account_id": f.account().id,
            "amount_in_source_currency": "50.00",
            "amount_in_destination_currency": "50.00",
            "transfer_date": NOW,
        },
        {"note": "Updated"},
    ),
    Resource(
        "/api/expenses",
        lambda f: {
            "shop_id": f.shop().id,
            "transaction_currency_id": f.user.base_currency_id,
            "expense_date": NOW,
        },
        {"note": "Updated"},
    ),
    Resource(
        "/api/liabilities",
        lambda f: {
            "bank_account_id": f.loan_account().id,
            "liability_category_id": f.liability_category().id,
            "product_id": f.product().id,
            "principal_amount": "5000.00",
            "start_date": NOW,
            "installment_count": 10,
            "installment_amount": "500.00",
        },
        {"principal_amount": "4000.00", "installment_count": 8},
    ),
]
BY_PATH = {r.path: r for r in RESOURCES}
UNIQUE = [r for r in RESOURCES if r.unique]
# Resources whose body refers to other rows (an account group, a currency, ...), with those fields.
REFERENCES = {
    "/api/bank-accounts": ["bank_account_group_id", "currency_id"],
    "/api/products": ["product_category_id"],
    "/api/incomes": ["bank_account_id", "income_category_id", "transaction_currency_id"],
    "/api/transfers": ["from_account_id", "to_account_id"],
    "/api/expenses": ["shop_id", "transaction_currency_id"],
    "/api/liabilities": ["bank_account_id", "liability_category_id", "product_id"],
}
# References that may be left out or cleared again.
OPTIONAL_REFERENCES = [
    ("/api/liabilities", "product_id"),
]

each_resource = pytest.mark.parametrize("resource", RESOURCES, ids=str)


def post(client: TestClient, resource: Resource, body: dict[str, Any]) -> dict[str, Any]:
    response = client.post(resource.path, json=body)
    assert response.status_code == 201, response.json()
    return response.json()


# Lists that come a page at a time, as {"items": [...], "total": ...}; the others are plain arrays.
PAGED = {"/api/incomes", "/api/expenses", "/api/transfers"}


def listed_ids(client: TestClient, path: str) -> list[int]:
    body = client.get(path).json()
    rows = body["items"] if path in PAGED else body
    return [row["id"] for row in rows]


def assert_echoes(data: dict[str, Any], body: dict[str, Any]) -> None:
    """Every field sent comes back; numbers are compared as decimals and datetimes by their instant."""
    for key, sent in body.items():
        got = data[key]
        if key.endswith("_date"):
            assert got.replace("Z", "+00:00") == sent, key
        elif isinstance(sent, str) and sent.replace(".", "").isdigit():
            assert Decimal(got) == Decimal(sent), key
        else:
            assert got == sent, key


@each_resource
def test_lifecycle(client: TestClient, make: Factory, resource: Resource):
    body = resource.create(make)
    created = post(client, resource, body)
    assert_echoes(created, body)
    url = f"{resource.path}/{created['id']}"

    assert client.get(url).json() == created
    assert created["id"] in listed_ids(client, resource.path)

    response = client.patch(url, json={})  # changes nothing (a currency's `updated_at` is still bumped)
    assert response.status_code == 200
    assert response.json() | {"updated_at": None} == created | {"updated_at": None}

    response = client.patch(url, json=resource.update)
    assert response.status_code == 200, response.json()
    assert_echoes(response.json(), resource.update)
    assert client.get(url).json() == response.json()

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404


@pytest.mark.parametrize("resource", UNIQUE, ids=str)
def test_duplicate_is_refused(client: TestClient, make: Factory, resource: Resource):
    body = resource.create(make)
    first = post(client, resource, body)

    response = client.post(resource.path, json=body)
    assert response.status_code == 400
    assert "already exists" in response.json()["detail"]

    # Changing another row to a taken value is refused too; keeping a row's own value is not a clash.
    other = post(client, resource, {**body, **resource.update})
    for field in resource.unique:
        taken = {field: first[field]}
        response = client.patch(f"{resource.path}/{other['id']}", json=taken)
        assert response.status_code == 400, field
        assert client.patch(f"{resource.path}/{first['id']}", json=taken).status_code == 200


@pytest.mark.parametrize("resource", UNIQUE, ids=str)
def test_unique_per_user(
    client: TestClient, other_client: TestClient, make: Factory, make_other: Factory, resource: Resource
):
    post(other_client, resource, resource.create(make_other))
    post(client, resource, resource.create(make))


@each_resource
@pytest.mark.parametrize("method", ["GET", "PATCH", "DELETE"])
def test_missing_is_not_found(client: TestClient, resource: Resource, method: str):
    response = client.request(method, f"{resource.path}/9999", json=resource.update if method == "PATCH" else None)
    assert response.status_code == 404


@each_resource
def test_other_users_rows_are_invisible(
    client: TestClient, other_client: TestClient, make_other: Factory, resource: Resource
):
    theirs = post(other_client, resource, resource.create(make_other))
    url = f"{resource.path}/{theirs['id']}"

    assert theirs["id"] not in listed_ids(client, resource.path)
    assert client.get(url).status_code == 404
    assert client.patch(url, json=resource.update).status_code == 404
    assert client.delete(url).status_code == 404
    assert other_client.get(url).json() == theirs


def references() -> list[tuple[Resource, str]]:
    return [(BY_PATH[path], field) for path, fields in REFERENCES.items() for field in fields]


@pytest.mark.parametrize(("resource", "field"), references(), ids=str)
def test_references_must_be_own_existing_rows(
    client: TestClient, make: Factory, make_other: Factory, resource: Resource, field: str
):
    """An id in the body that names a missing row, or another user's, is refused on create and on update."""
    body = resource.create(make)
    created = post(client, resource, body)
    url = f"{resource.path}/{created['id']}"

    for bad in (resource.create(make_other)[field], 9999):
        for response in (client.post(resource.path, json={**body, field: bad}), client.patch(url, json={field: bad})):
            assert response.status_code in (400, 404), (field, bad)
            detail = response.json()["detail"].lower()
            assert "invalid" in detail or "not found" in detail, detail
    assert client.get(url).json() == created


@pytest.mark.parametrize(("path", "field"), OPTIONAL_REFERENCES)
def test_optional_reference_can_be_left_out_and_cleared(client: TestClient, make: Factory, path: str, field: str):
    resource = BY_PATH[path]
    body = resource.create(make)
    created = post(client, resource, body)
    assert created[field] is not None

    response = client.patch(f"{path}/{created['id']}", json={field: None})
    assert response.status_code == 200
    assert response.json()[field] is None

    body = resource.create(make)  # fresh referenced rows: a liability's loan account takes one liability only
    del body[field]
    assert post(client, resource, body)[field] is None


@each_resource
def test_patch_rejects_null(client: TestClient, make: Factory, resource: Resource):
    created = post(client, resource, resource.create(make))
    field = next(iter(resource.update))
    response = client.patch(f"{resource.path}/{created['id']}", json={field: None})
    assert response.status_code == 422


@each_resource
@pytest.mark.parametrize(
    ("method", "suffix"), [("GET", ""), ("POST", ""), ("GET", "/1"), ("PATCH", "/1"), ("DELETE", "/1")]
)
def test_requires_authentication(client: TestClient, resource: Resource, method: str, suffix: str):
    client.headers.pop("Authorization")
    assert client.request(method, resource.path + suffix, json={}).status_code == 401

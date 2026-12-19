"""Creating an income, expense or transfer with its tags in one request (`tag_ids` in the body).

The three kinds share one implementation, so each test runs for each of them.
"""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.tests.conftest import Factory

DATE = "2026-03-15T12:00:00Z"

pytestmark = pytest.mark.parametrize("kind", ["income", "expense", "transfer"])


def body(make: Factory, kind: str, **fields: Any) -> dict[str, Any]:
    """A valid body for a new `kind`, plus `fields`."""
    currency_id = make.user.base_currency_id
    assert currency_id is not None
    if kind == "income":
        base = {
            "bank_account_id": make.account().id,
            "income_category_id": make.income_category().id,
            "transaction_currency_id": currency_id,
            "amount_in_transaction_currency": "10.00",
            "amount_in_bank_account_currency": "10.00",
            "income_date": DATE,
        }
    elif kind == "expense":
        base = {"shop_id": make.shop().id, "transaction_currency_id": currency_id, "expense_date": DATE}
    else:
        base = {
            "from_account_id": make.account().id,
            "to_account_id": make.account().id,
            "amount_in_source_currency": "10.00",
            "amount_in_destination_currency": "10.00",
            "transfer_date": DATE,
        }
    return {**base, **fields}


def count(client: TestClient, kind: str) -> int:
    return client.get(f"/api/{kind}s").json()["total"]


def test_created_with_its_tags(client: TestClient, make: Factory, kind: str) -> None:
    first, second = make.tag(), make.tag()

    response = client.post(f"/api/{kind}s", json=body(make, kind, tag_ids=[second.id, first.id]))
    assert response.status_code == 201, response.json()
    created = response.json()
    assert sorted(created["tag_ids"]) == sorted([first.id, second.id])

    # The same links through the parent, its tag routes and the tags.
    assert client.get(f"/api/{kind}s/{created['id']}").json() == created
    links = client.get(f"/api/{kind}s/{created['id']}/tags").json()
    assert sorted(link["tag_id"] for link in links) == sorted([first.id, second.id])
    assert client.get(f"/api/tags/{first.id}").json()[f"{kind}_ids"] == [created["id"]]


def test_tags_can_be_left_out(client: TestClient, make: Factory, kind: str) -> None:
    response = client.post(f"/api/{kind}s", json=body(make, kind))
    assert response.status_code == 201, response.json()
    assert response.json()["tag_ids"] == []


def test_a_bad_tag_stores_nothing(client: TestClient, make: Factory, make_other: Factory, kind: str) -> None:
    own = make.tag().id
    for bad in (make_other.tag().id, 9999):
        response = client.post(f"/api/{kind}s", json=body(make, kind, tag_ids=[own, bad]))
        assert response.status_code == 400
        assert response.json()["detail"] == "Invalid tag"
    assert count(client, kind) == 0


def test_a_tag_can_come_only_once(client: TestClient, make: Factory, kind: str) -> None:
    tag_id = make.tag().id

    response = client.post(f"/api/{kind}s", json=body(make, kind, tag_ids=[tag_id, tag_id]))
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "tag_ids"]
    assert count(client, kind) == 0

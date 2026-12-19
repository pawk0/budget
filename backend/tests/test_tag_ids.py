"""Creating an income, expense or transfer with its tags, or replacing them, in one request (`tag_ids` in the body).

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


def create(client: TestClient, make: Factory, kind: str, tag_ids: list[int]) -> dict[str, Any]:
    response = client.post(f"/api/{kind}s", json=body(make, kind, tag_ids=tag_ids))
    assert response.status_code == 201, response.json()
    return response.json()


def test_an_update_replaces_the_tags(client: TestClient, make: Factory, kind: str) -> None:
    kept, dropped, added = make.tag(), make.tag(), make.tag()
    created = create(client, make, kind, [kept.id, dropped.id])
    url = f"/api/{kind}s/{created['id']}"

    response = client.patch(url, json={"note": "Retagged", "tag_ids": [added.id, kept.id]})
    assert response.status_code == 200, response.json()
    updated = response.json()
    assert (updated["note"], sorted(updated["tag_ids"])) == ("Retagged", sorted([kept.id, added.id]))
    assert client.get(url).json() == updated
    assert client.get(f"/api/tags/{dropped.id}").json()[f"{kind}_ids"] == []
    assert client.get(f"/api/tags/{added.id}").json()[f"{kind}_ids"] == [created["id"]]

    # Left out, the tags stay; an empty list removes them all.
    assert client.patch(url, json={"note": "Again"}).json()["tag_ids"] == updated["tag_ids"]
    assert client.patch(url, json={"tag_ids": []}).json()["tag_ids"] == []


def test_an_update_with_a_bad_tag_changes_nothing(
    client: TestClient, make: Factory, make_other: Factory, kind: str
) -> None:
    created = create(client, make, kind, [make.tag().id])
    url = f"/api/{kind}s/{created['id']}"
    for bad in (make_other.tag().id, 9999):
        response = client.patch(url, json={"note": "Changed", "tag_ids": [make.tag().id, bad]})
        assert response.status_code == 400
        assert response.json()["detail"] == "Invalid tag"
    assert client.get(url).json() == created


@pytest.mark.parametrize("case", ["null", "repeated"])
def test_an_update_needs_a_list_of_distinct_tags(client: TestClient, make: Factory, kind: str, case: str) -> None:
    created = create(client, make, kind, [])
    tag_id = make.tag().id
    sent = None if case == "null" else [tag_id, tag_id]

    response = client.patch(f"/api/{kind}s/{created['id']}", json={"tag_ids": sent})
    assert response.status_code == 422
    assert client.get(f"/api/{kind}s/{created['id']}").json() == created

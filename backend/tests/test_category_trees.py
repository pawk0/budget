"""Income and product categories form trees: a category may have a parent, and must not end up its own ancestor.

Deleting a category that has subcategories is refused; see test_delete_guards.py.
"""

from typing import Any

import pytest
from fastapi.testclient import TestClient

CATEGORY_PATHS = ["/api/income-categories", "/api/product-categories"]

pytestmark = pytest.mark.parametrize("path", CATEGORY_PATHS, ids=lambda p: p.removeprefix("/api/"))


def create(client: TestClient, path: str, name: str, parent: dict[str, Any] | None = None) -> dict[str, Any]:
    response = client.post(path, json={"name": name, "parent_id": parent["id"] if parent else None})
    assert response.status_code == 201, response.json()
    return response.json()


def test_create_under_parent(client: TestClient, path: str):
    parent = create(client, path, "Parent")
    assert create(client, path, "Child", parent)["parent_id"] == parent["id"]


def test_parent_must_exist_and_be_own(client: TestClient, other_client: TestClient, path: str):
    theirs = create(other_client, path, "Theirs")
    mine = create(client, path, "Mine")

    for parent_id in (9999, theirs["id"]):
        response = client.post(path, json={"name": "Child", "parent_id": parent_id})
        assert response.status_code == 404
        assert "not found" in response.json()["detail"]

        assert client.patch(f"{path}/{mine['id']}", json={"parent_id": parent_id}).status_code == 404


def test_move_and_detach(client: TestClient, path: str):
    first, second = create(client, path, "First"), create(client, path, "Second")
    url = f"{path}/{second['id']}"

    assert client.patch(url, json={"parent_id": first["id"]}).json()["parent_id"] == first["id"]
    assert client.patch(url, json={"parent_id": None}).json()["parent_id"] is None


def test_cannot_be_own_parent(client: TestClient, path: str):
    category = create(client, path, "Self")
    response = client.patch(f"{path}/{category['id']}", json={"parent_id": category["id"]})
    assert response.status_code == 400
    assert "own parent" in response.json()["detail"]


def test_cannot_move_under_own_descendant(client: TestClient, path: str):
    root = create(client, path, "Root")
    child = create(client, path, "Child", root)
    grandchild = create(client, path, "Grandchild", child)

    for descendant in (child, grandchild):
        response = client.patch(f"{path}/{root['id']}", json={"parent_id": descendant["id"]})
        assert response.status_code == 400
        assert "circular reference" in response.json()["detail"]
    assert client.get(f"{path}/{root['id']}").json()["parent_id"] is None

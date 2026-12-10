"""Which products count as duplicates.

A product is identified by its name, package size and unit; a barcode, when it has one, identifies it too (again with
the package size and unit). A product used in an expense cannot be deleted; see test_delete_guards.py.
"""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.tests.conftest import Factory


@pytest.fixture
def product(make: Factory) -> dict[str, Any]:
    """Body of a product in a category of the test user's."""
    return {"name": "Milk", "barcode": "5901234", "product_category_id": make.product_category().id, "unit": "L"}


def create(client: TestClient, body: dict[str, Any]):
    return client.post("/api/products", json=body)


@pytest.mark.parametrize(
    "change",
    [
        {"name": "Water", "barcode": None},  # nothing shared
        {"barcode": "5909999", "package_size": "2"},  # same name, other size
        {"barcode": "5909999", "unit": "pcs"},  # same name, other unit
        {"name": "Water", "package_size": "2"},  # same barcode, other size
        {"name": "Water", "unit": "pcs"},  # same barcode, other unit
    ],
)
def test_distinct_products(client: TestClient, product: dict[str, Any], change: dict[str, Any]):
    assert create(client, product).status_code == 201
    assert create(client, {**product, **change}).status_code == 201


@pytest.mark.parametrize(
    "change",
    [
        {},
        {"barcode": "5909999"},  # same name, size and unit
        {"barcode": None},
        {"name": "Water"},  # same barcode, size and unit
    ],
)
def test_duplicate_products(client: TestClient, product: dict[str, Any], change: dict[str, Any]):
    assert create(client, product).status_code == 201

    response = create(client, {**product, **change})
    assert response.status_code == 400
    assert "already exists" in response.json()["detail"]


def test_products_without_barcode_do_not_clash_on_it(client: TestClient, product: dict[str, Any]):
    assert create(client, {**product, "barcode": None}).status_code == 201
    assert create(client, {**product, "barcode": None, "name": "Water"}).status_code == 201


def test_update_into_duplicate_is_refused(client: TestClient, product: dict[str, Any]):
    assert create(client, product).status_code == 201
    other = create(client, {**product, "name": "Water", "barcode": None, "package_size": "2"}).json()
    url = f"/api/products/{other['id']}"

    # Each change alone leaves it distinct; together they make it the same as the first product.
    assert client.patch(url, json={"name": "Milk", "package_size": "1.5"}).status_code == 200
    response = client.patch(url, json={"package_size": "1"})
    assert response.status_code == 400
    assert "conflict" in response.json()["detail"]


def test_barcode_can_be_removed(client: TestClient, product: dict[str, Any]):
    created = create(client, product).json()

    response = client.patch(f"/api/products/{created['id']}", json={"barcode": None})
    assert response.status_code == 200
    assert response.json()["barcode"] is None

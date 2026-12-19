"""Searching shops and products by name with `q`, as the expense form autocompletes them."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.tests.conftest import Factory


def names(client: TestClient, path: str, **query: Any) -> list[str]:
    response = client.get(path, params=query)
    assert response.status_code == 200, response.json()
    return [row["name"] for row in response.json()]


@pytest.fixture
def shops(make: Factory) -> None:
    for name in ["Lidl", "Żabka", "Biedronka", "Auchan", "Mini Żabka"]:
        make.shop(name)


@pytest.mark.usefixtures("shops")
def test_shops_are_listed_by_name(client: TestClient) -> None:
    assert names(client, "/api/shops") == ["Auchan", "Biedronka", "Lidl", "Mini Żabka", "Żabka"]
    assert names(client, "/api/shops", limit=2) == ["Auchan", "Biedronka"]


@pytest.mark.usefixtures("shops")
def test_a_search_matches_any_part_of_a_name_in_any_case(client: TestClient) -> None:
    # Names that start with it first; "ż" matches "Ż", which SQLite's own lower() would not.
    assert names(client, "/api/shops", q="żAB") == ["Żabka", "Mini Żabka"]
    assert names(client, "/api/shops", q="i") == ["Biedronka", "Lidl", "Mini Żabka"]
    assert names(client, "/api/shops", q="i", limit=1) == ["Biedronka"]
    assert names(client, "/api/shops", q="Tesco") == []


def test_a_search_takes_wildcards_literally(client: TestClient, make: Factory) -> None:
    make.shop("100% Fruit")
    make.shop("1000 Things")
    make.shop("Corner_Shop")
    assert names(client, "/api/shops", q="100%") == ["100% Fruit"]
    assert names(client, "/api/shops", q="r_S") == ["Corner_Shop"]


def test_products_are_found_by_name_or_barcode(client: TestClient, make: Factory) -> None:
    make.product("Milk", barcode="5901234123457")
    make.product("Oat milk")
    make.product("Bread", barcode="5900000000001")
    assert names(client, "/api/products", q="milk") == ["Milk", "Oat milk"]
    assert names(client, "/api/products", q="590123") == ["Milk"]
    assert names(client, "/api/products") == ["Bread", "Milk", "Oat milk"]


def test_only_the_users_own_are_found(client: TestClient, make: Factory, make_other: Factory) -> None:
    make.shop("Lidl")
    make_other.shop("Lidl Express")
    make_other.product("Milk")
    assert names(client, "/api/shops", q="Lidl") == ["Lidl"]
    assert names(client, "/api/products", q="Milk") == []


@pytest.mark.parametrize("query", [{"q": ""}, {"limit": 0}, {"limit": 501}, {"name": "Lidl"}])
def test_a_bad_query_is_refused(client: TestClient, query: dict[str, Any]) -> None:
    assert client.get("/api/shops", params=query).status_code == 422

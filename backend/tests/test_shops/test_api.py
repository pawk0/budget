import pytest
from fastapi import status
from backend.app.models import Shop


def test_get_shops_empty(client, test_user):
    response = client.get("/shops")
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == []


@pytest.mark.parametrize("data,expected_status", [
    ({"name": "Good Shop"}, status.HTTP_201_CREATED),
    ({"name": "A" * 50}, status.HTTP_201_CREATED),
    ({}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": ""}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": "A"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": "A" * 51}, status.HTTP_422_UNPROCESSABLE_ENTITY),
])
def test_create_shop_various_inputs(client, data, expected_status):
    response = client.post("/shops", json=data)
    assert response.status_code == expected_status


def test_get_single_shop(client, test_user):
    # Create first
    create_res = client.post("/shops", json={"name": "Test Shop"})
    shop_id = create_res.json()["id"]

    response = client.get(f"/shops/{shop_id}")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["id"] == shop_id


def test_update_shop(client, test_user):
    create_res = client.post("/shops", json={"name": "Old Name"})
    shop_id = create_res.json()["id"]

    response = client.patch(
        f"/shops/{shop_id}",
        json={"name": "New Name"}
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["name"] == "New Name"


def test_delete_shop(client, test_user):
    create_res = client.post("/shops", json={"name": "To Delete"})
    shop_id = create_res.json()["id"]

    response = client.delete(f"/shops/{shop_id}")
    assert response.status_code == status.HTTP_204_NO_CONTENT

    get_response = client.get(f"/shops/{shop_id}")
    assert get_response.status_code == status.HTTP_404_NOT_FOUND


def test_shop_operations_with_invalid_id(client):
    # Test GET, PATCH, DELETE with non-existent ID
    for method in [client.get, client.patch, client.delete]:
        response = method("/shops/999")
        assert response.status_code in [status.HTTP_404_NOT_FOUND, status.HTTP_422_UNPROCESSABLE_ENTITY]


def test_shop_operations_unauthorized(client):
    # Test without authentication header
    client.headers = {}

    endpoints = [
        ("GET", "/shops"),
        ("GET", "/shops/1"),
        ("POST", "/shops"),
        ("PATCH", "/shops/1"),
        ("DELETE", "/shops/1")
    ]

    for method, url in endpoints:
        response = client.request(method, url)
        assert response.status_code == status.HTTP_401_UNAUTHORIZED

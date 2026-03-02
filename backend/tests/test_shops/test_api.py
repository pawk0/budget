import pytest
from fastapi import status


def test_get_shops_empty(client, test_user):
    response = client.get("/api/shops")
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == []


@pytest.mark.parametrize("data,expected_status", [
    ({"name": "Good Shop", "note": "Valid note"}, status.HTTP_201_CREATED),
    ({"name": "A" * 50, "note": "B" * 1000}, status.HTTP_201_CREATED),
    ({"name": "Shop", "note": None}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": "Shop", "note": ""}, status.HTTP_201_CREATED),
    ({"name": "Shop", "note": "C" * 1001}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": ""}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": "A"}, status.HTTP_422_UNPROCESSABLE_ENTITY),
    ({"name": "A" * 51}, status.HTTP_422_UNPROCESSABLE_ENTITY),
])
def test_create_shop_various_inputs(client, data, expected_status):
    response = client.post("/api/shops", json=data)
    assert response.status_code == expected_status

    if expected_status == status.HTTP_201_CREATED:
        response_data = response.json()
        assert "note" in response_data
        assert response_data["note"] == data.get("note", "")


def test_get_single_shop(client, test_user):
    create_res = client.post("/api/shops", json={"name": "Test Shop", "note": "Test note"})
    shop_id = create_res.json()["id"]

    response = client.get(f"/api/shops/{shop_id}")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["id"] == shop_id
    assert data["note"] == "Test note"


@pytest.mark.parametrize("update_data,expected_status", [
    # Valid updates
    ({"name": "New Name"}, status.HTTP_200_OK),
    ({"note": "Updated note"}, status.HTTP_200_OK),
    ({"name": "New Name", "note": "New note"}, status.HTTP_200_OK),
    ({"note": "B" * 1000}, status.HTTP_200_OK),
    ({"invalid_field": "value"}, status.HTTP_200_OK),  # Extra field, must be omitted

    # Negative test cases
    ({"note": None}, status.HTTP_422_UNPROCESSABLE_ENTITY),  # null
    ({"name": "A"}, status.HTTP_422_UNPROCESSABLE_ENTITY),  # Name too short
    ({"name": "A" * 51}, status.HTTP_422_UNPROCESSABLE_ENTITY),  # Name too long
    ({"note": "C" * 1001}, status.HTTP_422_UNPROCESSABLE_ENTITY),  # Note too long
    ({"name": "Valid", "note": "C" * 1001}, status.HTTP_422_UNPROCESSABLE_ENTITY),  # Multiple invalid fields
])
def test_update_shop(client, test_user, update_data, expected_status):
    # Create initial shop
    create_res = client.post("/api/shops", json={"name": "Old Name", "note": "Original note"})
    shop_id = create_res.json()["id"]
    original_shop = client.get(f"/api/shops/{shop_id}").json()

    # Attempt update
    response = client.patch(f"/api/shops/{shop_id}", json=update_data)
    assert response.status_code == expected_status

    if expected_status == status.HTTP_200_OK:
        # Verify successful update
        updated_data = response.json()
        expected_note = update_data.get("note", original_shop["note"]) or ""

        if "note" in update_data:
            assert updated_data["note"] == expected_note
        if "name" in update_data:
            assert updated_data["name"] == update_data["name"]
    else:
        # Verify no changes persisted
        current_shop = client.get(f"/api/shops/{shop_id}").json()
        assert current_shop["name"] == original_shop["name"]
        assert current_shop["note"] == original_shop["note"]


def test_delete_shop(client, test_user):
    create_res = client.post("/api/shops", json={"name": "To Delete", "note": "Delete me"})
    shop_id = create_res.json()["id"]

    response = client.delete(f"/api/shops/{shop_id}")
    assert response.status_code == status.HTTP_204_NO_CONTENT

    get_response = client.get(f"/api/shops/{shop_id}")
    assert get_response.status_code == status.HTTP_404_NOT_FOUND


def test_shop_operations_with_invalid_id(client):
    # Test GET, PATCH, DELETE with non-existent ID
    for method in [client.get, client.patch, client.delete]:
        response = method("/api/shops/999")
        assert response.status_code in [status.HTTP_404_NOT_FOUND, status.HTTP_422_UNPROCESSABLE_ENTITY]


def test_shop_operations_unauthorized(client):
    # Test without authentication header
    client.headers = {}

    test_data = [
        ("GET", "/api/shops", None),
        ("GET", "/api/shops/1", None),
        ("POST", "/api/shops", {"name": "Test"}),
        ("PATCH", "/api/shops/1", {"name": "Test"}),
        ("DELETE", "/api/shops/1", None)
    ]

    for method, url, data in test_data:
        response = client.request(method, url, json=data)
        assert response.status_code == status.HTTP_401_UNAUTHORIZED

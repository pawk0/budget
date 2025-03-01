import pytest
from fastapi import status
from backend.app.models import Shop


def test_get_shops_empty(client, test_user):
    response = client.get("/shops")
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == []


def test_create_shop(client, test_user):
    response = client.post(
        "/shops",
        json={"name": "API Shop"}
    )
    assert response.status_code == status.HTTP_201_CREATED
    data = response.json()
    assert data["name"] == "API Shop"
    assert data["user_id"] == test_user.id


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
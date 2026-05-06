from fastapi.testclient import TestClient
from sqlmodel import Session

from backend.app.models import User, ProductCategory


def test_product_category_api(client: TestClient, session: Session, test_user: User):
    # Create
    response = client.post(
        "/api/product-categories",
        json={"name": "API Category", "note": "API Note"}
    )
    assert response.status_code == 201
    assert response.json()["name"] == "API Category"
    cat_id = response.json()["id"]

    # Get
    response = client.get(f"/api/product-categories/{cat_id}")
    assert response.status_code == 200
    assert response.json()["name"] == "API Category"

    # List
    response = client.get("/api/product-categories")
    assert response.status_code == 200
    assert len(response.json()) >= 1

    # Update
    response = client.patch(
        f"/api/product-categories/{cat_id}",
        json={"name": "New API Cat"}
    )
    assert response.status_code == 200
    assert response.json()["name"] == "New API Cat"

    # Delete
    response = client.delete(f"/api/product-categories/{cat_id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/product-categories/{cat_id}")
    assert response.status_code == 404

def test_create_product_category_with_parent_api(client: TestClient, session: Session, test_user: User):
    parent = ProductCategory(user_id=test_user.id, name="Parent Cat")
    session.add(parent)
    session.commit()

    response = client.post(
        "/api/product-categories",
        json={"name": "Child Cat", "parent_id": parent.id}
    )
    assert response.status_code == 201
    assert response.json()["parent_id"] == parent.id

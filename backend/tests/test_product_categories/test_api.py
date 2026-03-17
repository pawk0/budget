from fastapi.testclient import TestClient
from sqlmodel import Session

from backend.app.models import User, ProductCategory


def test_create_product_category_api(client: TestClient, test_user: User):
    response = client.post(
        "/api/product-categories",
        json={"name": "API Category", "note": "API Note"}
    )
    assert response.status_code == 201
    assert response.json()["name"] == "API Category"

def test_get_product_category_api(client: TestClient, session: Session, test_user: User):
    cat = ProductCategory(user_id=test_user.id, name="Get API Cat")
    session.add(cat)
    session.commit()

    response = client.get(f"/api/product-categories/{cat.id}")
    assert response.status_code == 200
    assert response.json()["name"] == "Get API Cat"

def test_get_product_categories_api(client: TestClient, session: Session, test_user: User):
    cat = ProductCategory(user_id=test_user.id, name="List API Cat")
    session.add(cat)
    session.commit()

    response = client.get("/api/product-categories")
    assert response.status_code == 200
    assert len(response.json()) >= 1

def test_update_product_category_api(client: TestClient, session: Session, test_user: User):
    cat = ProductCategory(user_id=test_user.id, name="Old API Cat")
    session.add(cat)
    session.commit()

    response = client.patch(
        f"/api/product-categories/{cat.id}",
        json={"name": "New API Cat"}
    )
    assert response.status_code == 200
    assert response.json()["name"] == "New API Cat"

def test_delete_product_category_api(client: TestClient, session: Session, test_user: User):
    cat = ProductCategory(user_id=test_user.id, name="Delete API Cat")
    session.add(cat)
    session.commit()

    response = client.delete(f"/api/product-categories/{cat.id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/product-categories/{cat.id}")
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

def test_create_product_category_invalid_parent_api(client: TestClient, test_user: User):
    response = client.post(
        "/api/product-categories",
        json={"name": "Child Cat", "parent_id": 9999}
    )
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()

def test_update_product_category_circular_reference_api(client: TestClient, session: Session, test_user: User):
    parent = ProductCategory(user_id=test_user.id, name="Parent Node")
    session.add(parent)
    session.commit()

    child = ProductCategory(user_id=test_user.id, name="Child Node", parent_id=parent.id)
    session.add(child)
    session.commit()

    response = client.patch(
        f"/api/product-categories/{parent.id}",
        json={"parent_id": child.id}
    )
    assert response.status_code == 400
    assert "circular reference" in response.json()["detail"].lower()

def test_delete_product_category_with_subcategories_api(client: TestClient, session: Session, test_user: User):
    parent = ProductCategory(user_id=test_user.id, name="Parent Node")
    session.add(parent)
    session.commit()

    child = ProductCategory(user_id=test_user.id, name="Child Node", parent_id=parent.id)
    session.add(child)
    session.commit()

    response = client.delete(f"/api/product-categories/{parent.id}")
    assert response.status_code == 400
    assert "subcategories" in response.json()["detail"].lower()

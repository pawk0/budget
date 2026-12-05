from fastapi.testclient import TestClient
from sqlmodel import Session

from backend.app.models import IncomeCategory, User


def test_create_income_category_api(client: TestClient, test_user: User):
    response = client.post(
        "/api/income-categories",
        json={"name": "API Category", "note": "API Note"}
    )
    assert response.status_code == 201
    assert response.json()["name"] == "API Category"

def test_get_income_category_api(client: TestClient, session: Session, test_user: User):
    cat = IncomeCategory(user_id=test_user.id, name="Get API Cat")
    session.add(cat)
    session.commit()

    response = client.get(f"/api/income-categories/{cat.id}")
    assert response.status_code == 200
    assert response.json()["name"] == "Get API Cat"

def test_get_income_categories_api(client: TestClient, session: Session, test_user: User):
    cat = IncomeCategory(user_id=test_user.id, name="List API Cat")
    session.add(cat)
    session.commit()

    response = client.get("/api/income-categories")
    assert response.status_code == 200
    assert len(response.json()) >= 1

def test_update_income_category_api(client: TestClient, session: Session, test_user: User):
    cat = IncomeCategory(user_id=test_user.id, name="Old API Cat")
    session.add(cat)
    session.commit()

    response = client.patch(
        f"/api/income-categories/{cat.id}",
        json={"name": "New API Cat"}
    )
    assert response.status_code == 200
    assert response.json()["name"] == "New API Cat"

def test_delete_income_category_api(client: TestClient, session: Session, test_user: User):
    cat = IncomeCategory(user_id=test_user.id, name="Delete API Cat")
    session.add(cat)
    session.commit()

    response = client.delete(f"/api/income-categories/{cat.id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/income-categories/{cat.id}")
    assert response.status_code == 404

def test_create_income_category_with_parent_api(client: TestClient, session: Session, test_user: User):
    parent = IncomeCategory(user_id=test_user.id, name="Parent Cat")
    session.add(parent)
    session.commit()

    response = client.post(
        "/api/income-categories",
        json={"name": "Child Cat", "parent_id": parent.id}
    )
    assert response.status_code == 201
    assert response.json()["parent_id"] == parent.id

def test_create_income_category_invalid_parent_api(client: TestClient, test_user: User):
    response = client.post(
        "/api/income-categories",
        json={"name": "Child Cat", "parent_id": 9999}
    )
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()

def test_update_income_category_circular_reference_api(client: TestClient, session: Session, test_user: User):
    parent = IncomeCategory(user_id=test_user.id, name="Parent Node")
    session.add(parent)
    session.commit()

    child = IncomeCategory(user_id=test_user.id, name="Child Node", parent_id=parent.id)
    session.add(child)
    session.commit()

    response = client.patch(
        f"/api/income-categories/{parent.id}",
        json={"parent_id": child.id}
    )
    assert response.status_code == 400
    assert "circular reference" in response.json()["detail"].lower()

def test_delete_income_category_with_subcategories_api(client: TestClient, session: Session, test_user: User):
    parent = IncomeCategory(user_id=test_user.id, name="Parent Node")
    session.add(parent)
    session.commit()

    child = IncomeCategory(user_id=test_user.id, name="Child Node", parent_id=parent.id)
    session.add(child)
    session.commit()

    response = client.delete(f"/api/income-categories/{parent.id}")
    assert response.status_code == 400
    assert "subcategories" in response.json()["detail"].lower()

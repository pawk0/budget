import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session
from backend.app.models import User, IncomeCategory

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

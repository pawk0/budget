import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from backend.app.models import Product, ProductCategory, User


@pytest.fixture
def test_cat(session: Session, test_user: User):
    cat = ProductCategory(user_id=test_user.id, name="API Cat")
    session.add(cat)
    session.commit()
    session.refresh(cat)
    return cat

def test_create_product_api(client: TestClient, test_cat: ProductCategory, test_user: User):
    response = client.post(
        "/api/products",
        json={
            "name": "API Milk",
            "barcode": None,
            "product_category_id": test_cat.id,
            "package_size": 1.0,
            "unit": "L"
        }
    )
    assert response.status_code == 201
    assert response.json()["name"] == "API Milk"

def test_get_product_api(client: TestClient, session: Session, test_cat: ProductCategory, test_user: User):
    product = Product(
        user_id=test_user.id,
        name="Get API P",
        barcode=None,
        product_category_id=test_cat.id,
        package_size=1.0,
        unit="pcs"
    )
    session.add(product)
    session.commit()

    response = client.get(f"/api/products/{product.id}")
    assert response.status_code == 200
    assert response.json()["name"] == "Get API P"

def test_get_products_api(client: TestClient, session: Session, test_cat: ProductCategory, test_user: User):
    product = Product(
        user_id=test_user.id,
        name="List API P",
        barcode=None,
        product_category_id=test_cat.id,
        package_size=1.0,
        unit="pcs"
    )
    session.add(product)
    session.commit()

    response = client.get("/api/products")
    assert response.status_code == 200
    assert len(response.json()) >= 1

def test_update_product_api(client: TestClient, session: Session, test_cat: ProductCategory, test_user: User):
    product = Product(
        user_id=test_user.id,
        name="Old Name API",
        barcode=None,
        product_category_id=test_cat.id,
        package_size=1.0,
        unit="pcs"
    )
    session.add(product)
    session.commit()

    response = client.patch(
        f"/api/products/{product.id}",
        json={"name": "New Name API"}
    )
    assert response.status_code == 200
    assert response.json()["name"] == "New Name API"

def test_delete_product_api(client: TestClient, session: Session, test_cat: ProductCategory, test_user: User):
    product = Product(
        user_id=test_user.id,
        name="Delete API",
        barcode=None,
        product_category_id=test_cat.id,
        package_size=1.0,
        unit="pcs"
    )
    session.add(product)
    session.commit()

    response = client.delete(f"/api/products/{product.id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/products/{product.id}")
    assert response.status_code == 404

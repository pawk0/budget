from datetime import UTC, datetime
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.models import LiabilityCategory, Product, ProductCategory, User


@pytest.fixture
def test_setup(session: Session, test_user: User):
    cat = LiabilityCategory(user_id=test_user.id, name="Liability API Cat")
    session.add(cat)

    prod_cat = ProductCategory(user_id=test_user.id, name="Prod API Cat")
    session.add(prod_cat)
    session.flush()

    product = Product(
        user_id=test_user.id,
        name="Liability API Prod",
        product_category_id=prod_cat.id,
        package_size=Decimal("1"),
        unit="pcs",
        barcode=None,
    )
    session.add(product)

    session.commit()
    return cat, product


def test_liability_api(client: TestClient, test_user: User, test_setup):
    cat, product = test_setup

    # Create Liability
    response = client.post(
        "/api/liabilities",
        json={
            "liability_category_id": cat.id,
            "transaction_currency_id": test_user.base_currency_id,
            "product_id": product.id,
            "name": "Macbook HP",
            "principal_amount": "5000.00",
            "liability_date": datetime.now(UTC).isoformat(),
            "note": "0% APR",
        },
    )
    assert response.status_code == 201
    liability_id = response.json()["id"]

    # Get Liability
    response = client.get(f"/api/liabilities/{liability_id}")
    assert response.status_code == 200
    assert response.json()["name"] == "Macbook HP"

    # List all
    response = client.get("/api/liabilities")
    assert response.status_code == 200
    assert len(response.json()) >= 1

    # Update Liability
    response = client.patch(f"/api/liabilities/{liability_id}", json={"note": "Updated note"})
    assert response.status_code == 200
    assert response.json()["note"] == "Updated note"

    # Delete Liability
    response = client.delete(f"/api/liabilities/{liability_id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/liabilities/{liability_id}")
    assert response.status_code == 404

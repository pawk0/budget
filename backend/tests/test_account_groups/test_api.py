from fastapi.testclient import TestClient
from sqlmodel import Session
from backend.app.models import User, AccountGroup

def test_account_group_api(client: TestClient, session: Session, test_user: User):
    # Create
    response = client.post(
        "/api/account-groups",
        json={"name": "API Group", "note": "API Note"}
    )
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "API Group"
    assert data["id"] is not None
    group_id = data["id"]

    # Get
    response = client.get(f"/api/account-groups/{group_id}")
    assert response.status_code == 200
    assert response.json()["name"] == "API Group"

    # List
    response = client.get("/api/account-groups")
    assert response.status_code == 200
    assert len(response.json()) >= 1

    # Update
    response = client.patch(
        f"/api/account-groups/{group_id}",
        json={"name": "New Name"}
    )
    assert response.status_code == 200
    assert response.json()["name"] == "New Name"

    # Delete
    response = client.delete(f"/api/account-groups/{group_id}")
    assert response.status_code == 204

    # Verify deletion
    response = client.get(f"/api/account-groups/{group_id}")
    assert response.status_code == 404

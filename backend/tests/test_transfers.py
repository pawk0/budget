"""Transfer rules beyond the shared resource behaviour (test_resources.py)."""

from fastapi.testclient import TestClient

from backend.tests.conftest import Factory


def test_source_and_destination_must_differ(client: TestClient, make: Factory):
    account, other = make.account(), make.account()
    body = {
        "from_account_id": account.id,
        "to_account_id": account.id,
        "amount_in_source_currency": "1.00",
        "amount_in_destination_currency": "1.00",
        "transfer_date": "2026-01-15T12:00:00Z",
    }

    response = client.post("/api/transfers", json=body)
    assert response.status_code == 400
    assert "must be different" in response.json()["detail"]

    created = client.post("/api/transfers", json={**body, "to_account_id": other.id}).json()
    url = f"/api/transfers/{created['id']}"
    for change in ({"to_account_id": account.id}, {"from_account_id": other.id}):
        response = client.patch(url, json=change)
        assert response.status_code == 400
        assert "must be different" in response.json()["detail"]

    # Swapping both sides at once is fine.
    response = client.patch(url, json={"from_account_id": other.id, "to_account_id": account.id})
    assert response.status_code == 200

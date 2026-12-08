from fastapi.testclient import TestClient


def test_health_check_needs_no_sign_in(client: TestClient):
    client.headers.pop("Authorization")
    response = client.get("/api/health", follow_redirects=False)
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

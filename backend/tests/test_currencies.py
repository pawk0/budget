"""Currency rules beyond the shared resource behaviour (test_resources.py).

The base currency's rate is fixed at 1.0. A non-custom currency is frozen once anything uses it (see
test_delete_guards.py for each kind of use, and for the refused deletes).
"""

from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.models.currency import Currency
from backend.app.models.user import User
from backend.tests.conftest import Factory


def test_new_user_has_base_currency(client: TestClient, test_user: User):
    [currency] = client.get("/api/currencies").json()
    assert currency["id"] == test_user.base_currency_id
    assert currency["iso_code"] == "PLN"
    assert Decimal(currency["exchange_rate"]) == 1


def test_base_currency_rate_and_kind_are_fixed(client: TestClient, test_user: User):
    url = f"/api/currencies/{test_user.base_currency_id}"

    response = client.patch(url, json={"exchange_rate": "2.0"})
    assert response.status_code == 400
    assert "must remain 1.0" in response.json()["detail"]

    response = client.patch(url, json={"is_custom": True})
    assert response.status_code == 400
    assert "cannot be changed to custom" in response.json()["detail"]

    assert client.patch(url, json={"exchange_rate": "1.0", "name": "Zloty"}).status_code == 200


def test_base_currency_cannot_be_deleted(client: TestClient, test_user: User):
    response = client.delete(f"/api/currencies/{test_user.base_currency_id}")
    assert response.status_code == 400
    assert "base currency" in response.json()["detail"]


def test_custom_currency_stays_editable_when_used(client: TestClient, make: Factory):
    token = make.currency("TOK", is_custom=True)
    make.income(currency=token)

    response = client.patch(f"/api/currencies/{token.id}", json={"name": "Renamed token"})
    assert response.status_code == 200
    assert response.json()["name"] == "Renamed token"


def test_update_bumps_updated_at(client: TestClient, make: Factory):
    euro = make.currency()
    before = client.get(f"/api/currencies/{euro.id}").json()["updated_at"]

    after = client.patch(f"/api/currencies/{euro.id}", json={"name": "Euro"}).json()["updated_at"]
    assert after > before


def test_bulk_rate_update_skips_base_custom_and_unknown(
    client: TestClient, session: Session, make: Factory, test_user: User
):
    euro = make.currency("EUR", rate="4.3")
    token = make.currency("TOK", rate="100", is_custom=True)
    session.commit()

    response = client.post(
        "/api/currencies/update-rates",
        json={
            "updates": [
                {"iso_code": "EUR", "exchange_rate": "4.5"},
                {"iso_code": "TOK", "exchange_rate": "150"},
                {"iso_code": "PLN", "exchange_rate": "2"},
                {"iso_code": "NON", "exchange_rate": "1"},
            ]
        },
    )

    assert response.status_code == 200
    [updated] = response.json()
    assert updated["iso_code"] == "EUR"
    assert Decimal(updated["exchange_rate"]) == Decimal("4.5")

    session.expire_all()
    assert session.get_one(Currency, euro.id).exchange_rate == Decimal("4.5")
    assert session.get_one(Currency, token.id).exchange_rate == Decimal("100")
    assert session.get_one(Currency, test_user.base_currency_id).exchange_rate == Decimal("1")


def test_bulk_rate_update_with_nothing_to_update(client: TestClient):
    response = client.post(
        "/api/currencies/update-rates", json={"updates": [{"iso_code": "NON", "exchange_rate": "1"}]}
    )
    assert response.status_code == 200
    assert response.json() == []


def test_bulk_rate_update_ignores_other_users_currencies(client: TestClient, make_other: Factory, session: Session):
    theirs = make_other.currency("EUR", rate="4.3")
    session.commit()

    response = client.post(
        "/api/currencies/update-rates", json={"updates": [{"iso_code": "EUR", "exchange_rate": "9"}]}
    )
    assert response.json() == []
    session.refresh(theirs)
    assert theirs.exchange_rate == Decimal("4.3")

import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.models import AccountGroup, BankAccount, User


@pytest.fixture
def test_setup(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Transfer API Group")
    session.add(group)
    session.flush()
    acc1 = BankAccount(
        user_id=test_user.id, name="Acc 1 API", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    acc2 = BankAccount(
        user_id=test_user.id, name="Acc 2 API", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(acc1)
    session.add(acc2)
    session.commit()
    return acc1, acc2


def test_transfer_api(client: TestClient, test_user: User, test_setup):
    acc1, acc2 = test_setup

    # Create
    response = client.post(
        "/api/transfers",
        json={
            "from_account_id": acc1.id,
            "to_account_id": acc2.id,
            "amount_in_source_currency": "50.00",
            "amount_in_destination_currency": "50.00",
            "transfer_date": datetime.datetime.now(datetime.UTC).isoformat(),
        },
    )
    assert response.status_code == 201
    transfer_id = response.json()["id"]

    # Get
    response = client.get(f"/api/transfers/{transfer_id}")
    assert response.status_code == 200

    # List
    response = client.get("/api/transfers")
    assert response.status_code == 200
    assert len(response.json()) >= 1

    # Update
    response = client.patch(f"/api/transfers/{transfer_id}", json={"note": "API Update"})
    assert response.status_code == 200

    # Delete
    response = client.delete(f"/api/transfers/{transfer_id}")
    assert response.status_code == 204

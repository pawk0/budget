from datetime import UTC, datetime

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.transfers import create_transfer, delete_transfer, get_transfer, get_transfers, update_transfer
from backend.app.models import AccountGroup, BankAccount, User
from backend.app.schemas import TransferCreate, TransferUpdate


@pytest.fixture
def test_setup(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Transfer Group")
    session.add(group)
    session.flush()
    acc1 = BankAccount(
        user_id=test_user.id, name="Acc 1", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    acc2 = BankAccount(
        user_id=test_user.id, name="Acc 2", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(acc1)
    session.add(acc2)
    session.commit()
    return acc1, acc2


def test_transfer_crud(session: Session, test_user: User, test_setup):
    acc1, acc2 = test_setup
    transfer_in = TransferCreate(
        from_account_id=acc1.id,
        to_account_id=acc2.id,
        amount_in_source_currency=100,
        amount_in_destination_currency=100,
        transfer_date=datetime.now(UTC),
    )
    transfer = create_transfer(session, test_user.id, transfer_in)
    session.commit()
    session.refresh(transfer)

    assert transfer.from_account_id == acc1.id
    assert len(get_transfers(session, test_user.id)) >= 1

    updated = update_transfer(session, test_user.id, transfer.id, TransferUpdate(note="Updated"))
    session.commit()
    assert updated.note == "Updated"

    # Test update accounts
    update_transfer(session, test_user.id, transfer.id, TransferUpdate(from_account_id=acc2.id, to_account_id=acc1.id))
    session.commit()

    delete_transfer(session, test_user.id, transfer.id)
    session.commit()
    with pytest.raises(HTTPException):
        get_transfer(session, test_user.id, transfer.id)


def test_transfer_errors(session: Session, test_user: User, test_setup):
    acc1, acc2 = test_setup

    # Same account
    with pytest.raises(HTTPException) as exc:
        create_transfer(
            session,
            test_user.id,
            TransferCreate(
                from_account_id=acc1.id,
                to_account_id=acc1.id,
                amount_in_source_currency=10,
                amount_in_destination_currency=10,
                transfer_date=datetime.now(UTC),
            ),
        )
    assert "must be different" in exc.value.detail

    # Invalid from account
    with pytest.raises(HTTPException):
        create_transfer(
            session,
            test_user.id,
            TransferCreate(
                from_account_id=999,
                to_account_id=acc2.id,
                amount_in_source_currency=10,
                amount_in_destination_currency=10,
                transfer_date=datetime.now(UTC),
            ),
        )

    # Invalid to account
    with pytest.raises(HTTPException):
        create_transfer(
            session,
            test_user.id,
            TransferCreate(
                from_account_id=acc1.id,
                to_account_id=999,
                amount_in_source_currency=10,
                amount_in_destination_currency=10,
                transfer_date=datetime.now(UTC),
            ),
        )

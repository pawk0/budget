import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.account_groups import (
    create_account_group,
    delete_account_group,
    get_account_group,
    get_account_groups,
    update_account_group,
)
from backend.app.models import BankAccount, User
from backend.app.schemas import AccountGroupCreate, AccountGroupUpdate


def test_create_account_group_crud(session: Session, test_user: User):
    group_in = AccountGroupCreate(name="Test Group", note="Test Note")
    group = create_account_group(session, test_user.id, group_in)
    session.commit()
    session.refresh(group)

    assert group.name == "Test Group"
    assert group.note == "Test Note"
    assert group.user_id == test_user.id


def test_create_duplicate_account_group_crud(session: Session, test_user: User):
    group_in = AccountGroupCreate(name="Duplicate Group")
    create_account_group(session, test_user.id, group_in)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        create_account_group(session, test_user.id, group_in)
    assert exc.value.status_code == 400
    assert "already exists" in exc.value.detail


def test_get_account_group_crud(session: Session, test_user: User):
    group_in = AccountGroupCreate(name="Get Group")
    group = create_account_group(session, test_user.id, group_in)
    session.commit()

    fetched_group = get_account_group(session, test_user.id, group.id)
    assert fetched_group.id == group.id
    assert fetched_group.name == "Get Group"


def test_get_nonexistent_account_group_crud(session: Session, test_user: User):
    with pytest.raises(HTTPException) as exc:
        get_account_group(session, test_user.id, 999)
    assert exc.value.status_code == 404


def test_get_account_groups_crud(session: Session, test_user: User):
    group_in1 = AccountGroupCreate(name="Group 1")
    group_in2 = AccountGroupCreate(name="Group 2")
    create_account_group(session, test_user.id, group_in1)
    create_account_group(session, test_user.id, group_in2)
    session.commit()

    groups = get_account_groups(session, test_user.id)
    assert len(groups) == 2
    assert any(g.name == "Group 1" for g in groups)
    assert any(g.name == "Group 2" for g in groups)


def test_update_account_group_crud(session: Session, test_user: User):
    group_in = AccountGroupCreate(name="Original Name")
    group = create_account_group(session, test_user.id, group_in)
    session.commit()

    update_in = AccountGroupUpdate(name="Updated Name", note="Updated Note")
    updated_group = update_account_group(session, test_user.id, group.id, update_in)
    session.commit()

    assert updated_group.name == "Updated Name"
    assert updated_group.note == "Updated Note"


def test_update_account_group_duplicate_name_crud(session: Session, test_user: User):
    create_account_group(session, test_user.id, AccountGroupCreate(name="Group 1"))
    group2 = create_account_group(session, test_user.id, AccountGroupCreate(name="Group 2"))
    session.commit()

    update_in = AccountGroupUpdate(name="Group 1")
    with pytest.raises(HTTPException) as exc:
        update_account_group(session, test_user.id, group2.id, update_in)
    assert exc.value.status_code == 400


def test_delete_account_group_crud(session: Session, test_user: User):
    group = create_account_group(session, test_user.id, AccountGroupCreate(name="To Delete"))
    session.commit()

    delete_account_group(session, test_user.id, group.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_account_group(session, test_user.id, group.id)
    assert exc.value.status_code == 404


def test_delete_account_group_with_accounts_crud(session: Session, test_user: User):
    group = create_account_group(session, test_user.id, AccountGroupCreate(name="Has Accounts"))
    session.commit()

    account = BankAccount(
        name="Test Account",
        user_id=test_user.id,
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
    )
    session.add(account)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_account_group(session, test_user.id, group.id)
    assert exc.value.status_code == 400
    assert "has bank accounts" in exc.value.detail

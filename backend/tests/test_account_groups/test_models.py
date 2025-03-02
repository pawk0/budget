# tests/test_account_groups/test_models.py
import pytest
from sqlmodel import Session, select
from sqlalchemy.exc import IntegrityError
from backend.app.models import AccountGroup, User, BankAccount


@pytest.mark.parametrize("test_data", [
    {"name": "Personal Accounts", "note": "Personal banking"},
    {"name": "Business", "note": ""},
    {"name": "A" * 30},  # Max length
])
def test_account_group_creation(session: Session, test_user: User, test_data):
    # Direct model instantiation
    group = AccountGroup(
        user_id=test_user.id,
        **test_data
    )

    session.add(group)
    session.commit()
    session.refresh(group)

    # Verify persistence
    assert group.id is not None
    assert group.name == test_data["name"]
    assert group.note == test_data.get("note", "")
    assert group.user_id == test_user.id


def test_account_group_unique_constraint(session: Session, test_user: User):
    # Create first group
    group1 = AccountGroup(user_id=test_user.id, name="Duplicates")
    session.add(group1)
    session.commit()

    # Try duplicate
    group2 = AccountGroup(user_id=test_user.id, name="Duplicates")
    session.add(group2)

    with pytest.raises(IntegrityError):
        session.commit()


def test_account_group_relationships(session: Session, test_user: User):
    # Create group and bank account directly
    group = AccountGroup(user_id=test_user.id, name="With Account")

    session.add(group)
    session.flush()
    session.refresh(group)

    account = BankAccount(
        name="Test Account",
        user_id=test_user.id,
        bank_account_group_id=group.id,
        currency_id=1  # Using User's default base currency
    )

    session.add(account)
    session.commit()

    session.refresh(group)
    session.refresh(account)

    # Test relationships
    assert group.bank_accounts == [account]
    assert group.user_id == test_user.id
    assert account.bank_account_group_id == group.id


def test_account_group_deletion_protection(session: Session, test_user: User):
    # Create group with bank account
    group = AccountGroup(user_id=test_user.id, name="Protected")
    session.add(group)
    session.flush()
    session.refresh(group)

    account = BankAccount(
        name="Test Account",
        user_id=test_user.id,
        bank_account_group_id=group.id,
        currency_id=1  # Ensure this currency exists
    )
    session.add(account)
    session.commit()
    session.refresh(account)

    # Verify relationship
    assert group.bank_accounts == [account]

    # Attempt deletion
    session.delete(group)
    with pytest.raises(IntegrityError) as exc:
        session.commit()


def test_account_group_successful_deletion(session: Session, test_user: User):
    # Create standalone group
    group = AccountGroup(user_id=test_user.id, name="To Delete")
    session.add(group)
    session.commit()

    # Delete and verify
    session.delete(group)
    session.commit()

    result = session.exec(select(AccountGroup).where(AccountGroup.id == group.id)).first()
    assert result is None

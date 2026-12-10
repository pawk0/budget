from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError
from ..models.bank_account import AccountGroup
from ..schemas.account_group import AccountGroupCreate, AccountGroupUpdate
from .common import apply_update, ensure_unique, get_owned, has_related

DUPLICATE_NAME = "Account group with this name already exists"


def get_account_group(session: Session, user_id: int, group_id: int) -> AccountGroup:
    """Get a specific account group by ID for a user."""
    return get_owned(session, AccountGroup, user_id, group_id, "Account group not found")


def get_account_groups(session: Session, user_id: int) -> Sequence[AccountGroup]:
    """Get all account groups for a user."""
    return session.scalars(select(AccountGroup).where(AccountGroup.user_id == user_id)).all()


def create_account_group(session: Session, user_id: int, group: AccountGroupCreate) -> AccountGroup:
    """Create a new account group for a user."""
    ensure_unique(session, AccountGroup, user_id, DUPLICATE_NAME, name=group.name)

    db_group = AccountGroup(user_id=user_id, **group.model_dump())
    session.add(db_group)
    return db_group


def update_account_group(
    session: Session, user_id: int, group_id: int, group_update: AccountGroupUpdate
) -> AccountGroup:
    """Update an account group."""
    db_group = get_account_group(session, user_id, group_id)

    if group_update.name is not None:
        ensure_unique(session, AccountGroup, user_id, DUPLICATE_NAME, exclude_id=group_id, name=group_update.name)

    apply_update(db_group, group_update)
    return db_group


def delete_account_group(session: Session, user_id: int, group_id: int) -> None:
    """Delete an account group."""
    db_group = get_account_group(session, user_id, group_id)

    if has_related(session, AccountGroup.bank_accounts, db_group.id):
        raise InvalidInputError("Cannot delete account group that has bank accounts")

    session.delete(db_group)

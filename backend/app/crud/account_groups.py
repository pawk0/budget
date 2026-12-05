from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlmodel import Session, select

from ..models import AccountGroup
from ..schemas import AccountGroupCreate, AccountGroupUpdate


def get_account_group(session: Session, user_id: int, group_id: int) -> AccountGroup:
    """Get a specific account group by ID for a user."""
    statement = select(AccountGroup).where(
        AccountGroup.user_id == user_id,
        AccountGroup.id == group_id
    )
    group = session.exec(statement).first()

    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account group not found"
        )
    return group


def get_account_groups(session: Session, user_id: int) -> Sequence[AccountGroup]:
    """Get all account groups for a user."""
    statement = select(AccountGroup).where(
        AccountGroup.user_id == user_id,
    )
    groups = session.exec(statement).all()
    return groups


def create_account_group(
        session: Session,
        user_id: int,
        group: AccountGroupCreate
) -> AccountGroup:
    """Create a new account group for a user."""
    # Check if group with same name exists
    statement = select(AccountGroup).where(
        AccountGroup.user_id == user_id,
        AccountGroup.name == group.name
    )
    existing = session.exec(statement).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account group with this name already exists"
        )

    db_group = AccountGroup(
        user_id=user_id,
        name=group.name,
        note=group.note
    )
    session.add(db_group)
    return db_group


def update_account_group(
        session: Session,
        user_id: int,
        group_id: int,
        group_update: AccountGroupUpdate
) -> AccountGroup:
    """Update an account group."""
    db_group = get_account_group(session, user_id, group_id)

    # Check if update would create a duplicate name
    if group_update.name:
        statement = select(AccountGroup).where(
            AccountGroup.user_id == user_id,
            AccountGroup.id != group_id,
            AccountGroup.name == group_update.name
        )
        existing = session.exec(statement).first()

        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Account group with this name already exists"
            )

    # Update fields
    update_data = group_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_group, key, value)

    session.add(db_group)
    return db_group


def delete_account_group(session: Session, user_id: int, group_id: int) -> None:
    """Delete an account group."""
    db_group = get_account_group(session, user_id, group_id)

    # Check if group has any bank accounts
    if db_group.bank_accounts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete account group that has bank accounts"
        )

    session.delete(db_group)

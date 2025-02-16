from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import AccountGroup
from ..schemas.schemas import AccountGroupCreate, AccountGroupUpdate

def get_account_group(session: Session, user_id: int, group_id: int) -> AccountGroup:
    """Get a specific account group by ID for a user."""
    group = session.exec(
        select(AccountGroup).where(
            AccountGroup.user_id == user_id,
            AccountGroup.id == group_id
        )
    ).first()
    
    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Account group not found"
        )
    return group

def get_account_groups(session: Session, user_id: int) -> List[AccountGroup]:
    """Get all account groups for a user."""
    return session.exec(
        select(AccountGroup).where(AccountGroup.user_id == user_id)
    ).all()

def create_account_group(
    session: Session,
    user_id: int,
    group: AccountGroupCreate
) -> AccountGroup:
    """Create a new account group for a user."""
    # Check if group with same name exists
    existing = session.exec(
        select(AccountGroup).where(
            AccountGroup.user_id == user_id,
            AccountGroup.name == group.name
        )
    ).first()
    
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
    session.commit()
    session.refresh(db_group)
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
        existing = session.exec(
            select(AccountGroup).where(
                AccountGroup.user_id == user_id,
                AccountGroup.id != group_id,
                AccountGroup.name == group_update.name
            )
        ).first()
        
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
    session.commit()
    session.refresh(db_group)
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
    session.commit() 
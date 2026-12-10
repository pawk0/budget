from fastapi import APIRouter, status

from ...crud import account_groups as account_group_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.account_group import AccountGroupCreate, AccountGroupResponse, AccountGroupUpdate
from ...utils import commit, commit_and_refresh
from .errors import IN_USE

router = APIRouter(prefix="/account-groups", tags=["account groups"])


@router.get("/{group_id}", response_model=AccountGroupResponse)
def get_account_group(group_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific account group by ID."""
    return account_group_crud.get_account_group(session, user_id, group_id)


@router.get("", response_model=list[AccountGroupResponse])
def get_account_groups(user_id: UserIdDep, session: SessionDep):
    """Get all account groups for the current user."""
    return account_group_crud.get_account_groups(session, user_id)


@router.post("", response_model=AccountGroupResponse, status_code=status.HTTP_201_CREATED)
def create_account_group(group: AccountGroupCreate, user_id: UserIdDep, session: SessionDep):
    """Create a new account group."""
    db_item = account_group_crud.create_account_group(session, user_id, group)
    return commit_and_refresh(session, db_item)


@router.patch("/{group_id}", response_model=AccountGroupResponse)
def update_account_group(
    group_id: int,
    group_update: AccountGroupUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update an account group."""
    db_item = account_group_crud.update_account_group(session, user_id, group_id, group_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT, responses=IN_USE)
def delete_account_group(group_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete an account group."""
    account_group_crud.delete_account_group(session, user_id, group_id)
    commit(session)

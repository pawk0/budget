from typing import Annotated, List
from fastapi import APIRouter, Depends
from ..database import SessionDep
from ..models.models import User
from ..schemas import AccountGroupCreate, AccountGroupResponse, AccountGroupUpdate
from ..security import get_current_user
from ..crud import account_group as account_group_crud

router = APIRouter(
    prefix="/account-groups",
    tags=["account groups"]
)

@router.get("/", response_model=List[AccountGroupResponse])
async def get_account_groups(
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
):
    """Get all account groups for the current user."""
    return account_group_crud.get_account_groups(session, current_user.id)

@router.get("/{group_id}", response_model=AccountGroupResponse)
async def get_account_group(
    group_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
):
    """Get a specific account group by ID."""
    return account_group_crud.get_account_group(session, current_user.id, group_id)

@router.post("/", response_model=AccountGroupResponse)
async def create_account_group(
    group: AccountGroupCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
):
    """Create a new account group."""
    return account_group_crud.create_account_group(session, current_user.id, group)

@router.patch("/{group_id}", response_model=AccountGroupResponse)
async def update_account_group(
    group_id: int,
    group_update: AccountGroupUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
):
    """Update an account group."""
    return account_group_crud.update_account_group(
        session,
        current_user.id,
        group_id,
        group_update
    )

@router.delete("/{group_id}")
async def delete_account_group(
    group_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
):
    """Delete an account group."""
    account_group_crud.delete_account_group(session, current_user.id, group_id)
    return {"status": "success"} 
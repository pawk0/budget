from typing import Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from ..database import get_session
from ..models import User
from ..schemas import AccountGroupCreate, AccountGroupResponse, AccountGroupUpdate
from ..security import get_current_user
from ..crud import account_group as account_group_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/account-groups",
    tags=["account groups"]
)


@router.get("/{group_id}", response_model=AccountGroupResponse)
async def get_account_group(
        group_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get a specific account group by ID."""
    return account_group_crud.get_account_group(session, current_user.id, group_id)


@router.get("/", response_model=list[AccountGroupResponse])
async def get_account_groups(
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get all account groups for the current user."""
    return account_group_crud.get_account_groups(session, current_user.id)


@router.post("/", response_model=AccountGroupResponse, status_code=status.HTTP_201_CREATED)
async def create_account_group(
        group: AccountGroupCreate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Create a new account group."""
    with transactional_session(session, error_message="Failed to create Account Group"):
        db_item = account_group_crud.create_account_group(session, current_user.id, group)
    session.refresh(db_item)
    return db_item


@router.patch("/{group_id}", response_model=AccountGroupResponse)
async def update_account_group(
        group_id: int,
        group_update: AccountGroupUpdate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Update an account group."""
    with transactional_session(session, error_message="Failed to update Account Group"):
        db_item = account_group_crud.update_account_group(
            session,
            current_user.id,
            group_id,
            group_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account_group(
        group_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Delete an account group."""
    with transactional_session(session, error_message="Failed to delete Account Group"):
        account_group_crud.delete_account_group(session, current_user.id, group_id)

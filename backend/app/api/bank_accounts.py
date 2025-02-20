from typing import Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from ..database import get_session
from ..models import User
from ..schemas import BankAccountCreate, BankAccountResponse, BankAccountUpdate
from ..security import get_current_user
from ..crud import bank_account as bank_account_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/bank-accounts",
    tags=["bank accounts"]
)


@router.get("/{account_id}", response_model=BankAccountResponse)
async def get_bank_account(
        account_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get a specific bank account by ID."""
    return bank_account_crud.get_bank_account(session, current_user.id, account_id)


@router.get("/", response_model=list[BankAccountResponse])
async def get_bank_accounts(
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Get all bank accounts for the current user."""
    return bank_account_crud.get_bank_accounts(session, current_user.id)


@router.post("/", response_model=BankAccountResponse, status_code=status.HTTP_201_CREATED)
async def create_bank_account(
        account: BankAccountCreate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Create a new bank account."""
    with transactional_session(session, error_message="Failed to create Bank Account"):
        db_item = bank_account_crud.create_bank_account(session, current_user.id, account)
    session.refresh(db_item)
    return db_item


@router.patch("/{account_id}", response_model=BankAccountResponse)
async def update_bank_account(
        account_id: int,
        account_update: BankAccountUpdate,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Update a bank account."""
    with transactional_session(session, error_message="Failed to update Bank Account"):
        db_item = bank_account_crud.update_bank_account(
            session,
            current_user.id,
            account_id,
            account_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_bank_account(
        account_id: int,
        current_user: Annotated[User, Depends(get_current_user)],
        session: Session = Depends(get_session)
):
    """Delete a bank account."""
    with transactional_session(session, error_message="Failed to delete Bank Account"):
        bank_account_crud.delete_bank_account(session, current_user.id, account_id)

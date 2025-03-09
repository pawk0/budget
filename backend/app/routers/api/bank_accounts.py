from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import BankAccountCreate, BankAccountResponse, BankAccountUpdate
from backend.app.crud import bank_accounts as bank_account_crud
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/bank-accounts",
    tags=["bank accounts"]
)


@router.get("/{account_id}", response_model=BankAccountResponse)
def get_bank_account(
        account_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific bank account by ID."""
    return bank_account_crud.get_bank_account(session, user_id, account_id)


@router.get("/", response_model=list[BankAccountResponse])
def get_bank_accounts(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all bank accounts for the current user."""
    return bank_account_crud.get_bank_accounts(session, user_id)


@router.post("/", response_model=BankAccountResponse, status_code=status.HTTP_201_CREATED)
def create_bank_account(
        account: BankAccountCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new bank account."""
    with transactional_session(session, error_message="Failed to create Bank Account"):
        db_item = bank_account_crud.create_bank_account(session, user_id, account)
    session.refresh(db_item)
    return db_item


@router.patch("/{account_id}", response_model=BankAccountResponse)
def update_bank_account(
        account_id: int,
        account_update: BankAccountUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update a bank account."""
    with transactional_session(session, error_message="Failed to update Bank Account"):
        db_item = bank_account_crud.update_bank_account(
            session,
            user_id,
            account_id,
            account_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_bank_account(
        account_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete a bank account."""
    with transactional_session(session, error_message="Failed to delete Bank Account"):
        bank_account_crud.delete_bank_account(session, user_id, account_id)

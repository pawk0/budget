from fastapi import APIRouter, status

from ...crud import bank_accounts as bank_account_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.bank_account import BankAccountCreate, BankAccountResponse, BankAccountUpdate
from ...utils import commit, commit_and_refresh
from .errors import IN_USE

router = APIRouter(prefix="/bank-accounts", tags=["bank accounts"])


@router.get("/{account_id}", response_model=BankAccountResponse)
def get_bank_account(account_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific bank account by ID."""
    return bank_account_crud.get_bank_account(session, user_id, account_id)


@router.get("", response_model=list[BankAccountResponse])
def get_bank_accounts(user_id: UserIdDep, session: SessionDep):
    """Get all bank accounts for the current user."""
    return bank_account_crud.get_bank_accounts(session, user_id)


@router.post("", response_model=BankAccountResponse, status_code=status.HTTP_201_CREATED)
def create_bank_account(account: BankAccountCreate, user_id: UserIdDep, session: SessionDep):
    """Create a new bank account."""
    db_item = bank_account_crud.create_bank_account(session, user_id, account)
    return commit_and_refresh(session, db_item)


@router.patch("/{account_id}", response_model=BankAccountResponse)
def update_bank_account(
    account_id: int,
    account_update: BankAccountUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a bank account."""
    db_item = bank_account_crud.update_bank_account(session, user_id, account_id, account_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT, responses=IN_USE)
def delete_bank_account(account_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete a bank account."""
    bank_account_crud.delete_bank_account(session, user_id, account_id)
    commit(session)

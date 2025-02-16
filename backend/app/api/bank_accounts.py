from typing import Annotated, List
from fastapi import APIRouter, Depends
from sqlmodel import Session
from ..database import get_session
from ..models.models import User
from ..schemas.schemas import BankAccountCreate, BankAccountResponse, BankAccountUpdate
from ..security import get_current_user
from ..crud import bank_account as bank_account_crud

router = APIRouter(
    prefix="/bank-accounts",
    tags=["bank accounts"]
)

@router.get("/", response_model=List[BankAccountResponse])
async def get_bank_accounts(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get all bank accounts for the current user."""
    return bank_account_crud.get_bank_accounts(session, current_user.id)

@router.get("/{account_id}", response_model=BankAccountResponse)
async def get_bank_account(
    account_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get a specific bank account by ID."""
    return bank_account_crud.get_bank_account(session, current_user.id, account_id)

@router.post("/", response_model=BankAccountResponse)
async def create_bank_account(
    account: BankAccountCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Create a new bank account."""
    return bank_account_crud.create_bank_account(session, current_user.id, account)

@router.patch("/{account_id}", response_model=BankAccountResponse)
async def update_bank_account(
    account_id: int,
    account_update: BankAccountUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Update a bank account."""
    return bank_account_crud.update_bank_account(
        session,
        current_user.id,
        account_id,
        account_update
    )

@router.delete("/{account_id}")
async def delete_bank_account(
    account_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Delete a bank account."""
    bank_account_crud.delete_bank_account(session, current_user.id, account_id)
    return {"status": "success"} 
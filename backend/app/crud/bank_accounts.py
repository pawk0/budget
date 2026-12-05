from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlalchemy.orm import joinedload, selectinload
from sqlmodel import Session, select

from ..models import AccountGroup, BankAccount, Currency
from ..schemas import BankAccountCreate, BankAccountUpdate


def get_bank_account(session: Session, user_id: int, account_id: int) -> BankAccount:
    """Get a specific bank account by ID for a user."""
    statement = select(BankAccount).where(
        BankAccount.user_id == user_id,
        BankAccount.id == account_id
    )
    account = session.exec(statement).first()

    if not account:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bank account not found"
        )
    return account


def get_bank_accounts(session: Session, user_id: int) -> Sequence[BankAccount]:
    """Get all bank accounts for a user with eager-loaded relationships to avoid N+1."""
    statement = (
        select(BankAccount)
        .where(BankAccount.user_id == user_id)
        .options(
            joinedload(BankAccount.user),
            joinedload(BankAccount.currency),
            selectinload(BankAccount.incomes),
            selectinload(BankAccount.expense_payment_splits),
            selectinload(BankAccount.transfers_from),
            selectinload(BankAccount.transfers_to),
        )
    )
    bank_accounts = session.exec(statement).all()
    return bank_accounts


def validate_account_data(
        session: Session,
        user_id: int,
        bank_account_group_id: int,
        currency_id: int
) -> None:
    """Validate account group and currency belong to user."""
    validate_group_statement = select(AccountGroup).where(
        AccountGroup.user_id == user_id,
        AccountGroup.id == bank_account_group_id
    )
    group = session.exec(validate_group_statement).first()

    if not group:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid account group"
        )
    validate_currency_statement = select(Currency).where(
        Currency.user_id == user_id,
        Currency.id == currency_id
    )
    currency = session.exec(validate_currency_statement).first()

    if not currency:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid currency"
        )


def create_bank_account(
        session: Session,
        user_id: int,
        account: BankAccountCreate
) -> BankAccount:
    """Create a new bank account for a user."""
    # Validate account group and currency
    validate_account_data(session, user_id, account.bank_account_group_id, account.currency_id)

    # Check if account with same name exists
    statement = select(BankAccount).where(
        BankAccount.user_id == user_id,
        BankAccount.name == account.name
    )
    existing = session.exec(statement).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bank account with this name already exists"
        )

    db_account = BankAccount(
        user_id=user_id,
        **account.model_dump()
    )
    session.add(db_account)
    return db_account


def update_bank_account(
        session: Session,
        user_id: int,
        account_id: int,
        account_update: BankAccountUpdate
) -> BankAccount:
    """Update a bank account."""
    db_account = get_bank_account(session, user_id, account_id)

    # Validate account group and currency if they're being updated
    if account_update.bank_account_group_id is not None or account_update.currency_id is not None:
        validate_account_data(
            session,
            user_id,
            account_update.bank_account_group_id if account_update.bank_account_group_id is not None else db_account.bank_account_group_id,
            account_update.currency_id if account_update.currency_id is not None else db_account.currency_id
        )

    # Check if update would create a duplicate name
    if account_update.name:
        statement = select(BankAccount).where(
            BankAccount.user_id == user_id,
            BankAccount.id != account_id,
            BankAccount.name == account_update.name
        )
        existing = session.exec(statement).first()

        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bank account with this name already exists"
            )

    # Update fields
    update_data = account_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_account, key, value)

    session.add(db_account)
    return db_account


def delete_bank_account(session: Session, user_id: int, account_id: int) -> None:
    """Delete a bank account."""
    db_account = get_bank_account(session, user_id, account_id)

    # Check if account has any transactions
    if db_account.incomes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete bank account that has income transactions"
        )

    if db_account.transfers_from or db_account.transfers_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete bank account that has transfer transactions"
        )

    if db_account.expense_payment_splits:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete bank account that has expense transactions"
        )

    session.delete(db_account)

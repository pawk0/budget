from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlmodel import Session, select

from ..models import BankAccount, Currency, Income, IncomeCategory, Liability
from ..schemas import IncomeCreate, IncomeUpdate


def get_income(session: Session, user_id: int, income_id: int) -> Income:
    """Get a specific income by ID for a user."""
    statement = select(Income).where(
        Income.user_id == user_id,
        Income.id == income_id
    )
    income = session.exec(statement).first()

    if not income:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Income not found"
        )
    return income


def get_incomes(session: Session, user_id: int) -> Sequence[Income]:
    """Get all incomes for a user."""
    statement = select(Income).where(
        Income.user_id == user_id
    )
    incomes = session.exec(statement).all()
    return incomes


def validate_income_data(
        session: Session,
        user_id: int,
        bank_account_id: int,
        income_category_id: int,
        transaction_currency_id: int,
        liability_id: int | None = None
) -> tuple[BankAccount, IncomeCategory, Currency]:
    """Validate bank account, income category, currency and liability belong to user."""

    # Validate bank account
    statement_ba = select(BankAccount).where(
        BankAccount.user_id == user_id,
        BankAccount.id == bank_account_id
    )
    bank_account = session.exec(statement_ba).first()

    if not bank_account:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid bank account"
        )

    # Validate income category
    statement_ic = select(IncomeCategory).where(
        IncomeCategory.user_id == user_id,
        IncomeCategory.id == income_category_id
    )
    income_category = session.exec(statement_ic).first()

    if not income_category:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid income category"
        )

    # Validate currency
    statement_cur = select(Currency).where(
        Currency.user_id == user_id,
        Currency.id == transaction_currency_id
    )
    currency = session.exec(statement_cur).first()

    if not currency:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid currency"
        )

    # Validate liability if provided
    if liability_id is not None:
        statement_l = select(Liability).where(
            Liability.user_id == user_id,
            Liability.id == liability_id
        )
        liability = session.exec(statement_l).first()

        if not liability:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid liability"
            )

    return bank_account, income_category, currency


def create_income(
        session: Session,
        user_id: int,
        income: IncomeCreate
) -> Income:
    """Create a new income for a user."""
    # Validate all references
    validate_income_data(
        session,
        user_id,
        income.bank_account_id,
        income.income_category_id,
        income.transaction_currency_id,
        income.liability_id
    )

    db_income = Income(
        user_id=user_id,
        **income.model_dump()
    )
    session.add(db_income)
    return db_income


def update_income(
        session: Session,
        user_id: int,
        income_id: int,
        income_update: IncomeUpdate
) -> Income:
    """Update an income."""
    db_income = get_income(session, user_id, income_id)

    # If any of the references are being updated, validate them
    if (
            income_update.bank_account_id or
            income_update.income_category_id or
            income_update.transaction_currency_id or
            "liability_id" in income_update.model_fields_set
    ):
        new_liability_id = income_update.liability_id if "liability_id" in income_update.model_fields_set else db_income.liability_id

        validate_income_data(
            session,
            user_id,
            income_update.bank_account_id or db_income.bank_account_id,
            income_update.income_category_id or db_income.income_category_id,
            income_update.transaction_currency_id or db_income.transaction_currency_id,
            new_liability_id
        )

    # Update fields
    update_data = income_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_income, key, value)

    session.add(db_income)
    return db_income


def delete_income(session: Session, user_id: int, income_id: int) -> None:
    """Delete an income.

    This will automatically delete all associated income tags via cascade.
    """
    db_income = get_income(session, user_id, income_id)
    session.delete(db_income)

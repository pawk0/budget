from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..models import Currency, Expense, Liability, LiabilityCategory, Product
from ..schemas import LiabilityCreate, LiabilityUpdate


def get_liability(session: Session, user_id: int, liability_id: int) -> Liability:
    """Get a specific liability by ID for a user."""
    statement = select(Liability).where(Liability.user_id == user_id, Liability.id == liability_id)
    liability = session.scalars(statement).first()

    if not liability:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Liability not found")
    return liability


def get_liabilities(session: Session, user_id: int) -> Sequence[Liability]:
    """Get all liabilities for a user."""
    # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
    statement = (
        select(Liability)
        .where(Liability.user_id == user_id)
        .options(
            selectinload(Liability.incomes),
            selectinload(Liability.expenses).selectinload(Expense.expense_payment_splits),
        )
    )
    liabilities = session.scalars(statement).all()
    return liabilities


def validate_liability_data(
    session: Session, user_id: int, liability_category_id: int, transaction_currency_id: int, product_id: int | None
) -> None:
    """Validate category, currency and product belong to user."""
    # Validate category
    statement_c = select(LiabilityCategory).where(
        LiabilityCategory.user_id == user_id, LiabilityCategory.id == liability_category_id
    )
    category = session.scalars(statement_c).first()

    if not category:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid liability category")

    # Validate currency
    statement_curr = select(Currency).where(Currency.user_id == user_id, Currency.id == transaction_currency_id)
    currency = session.scalars(statement_curr).first()

    if not currency:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid currency")

    # Validate product if provided
    if product_id is not None:
        statement_p = select(Product).where(Product.user_id == user_id, Product.id == product_id)
        product = session.scalars(statement_p).first()

        if not product:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid product")


def create_liability(session: Session, user_id: int, liability: LiabilityCreate) -> Liability:
    """Create a new liability for a user."""

    # Validate references
    validate_liability_data(
        session, user_id, liability.liability_category_id, liability.transaction_currency_id, liability.product_id
    )

    db_liability = Liability(user_id=user_id, **liability.model_dump())
    session.add(db_liability)
    return db_liability


def update_liability(session: Session, user_id: int, liability_id: int, liability_update: LiabilityUpdate) -> Liability:
    """Update a liability."""
    db_liability = get_liability(session, user_id, liability_id)

    # If any of the references are being updated, validate them
    if (
        liability_update.liability_category_id is not None
        or liability_update.transaction_currency_id is not None
        or liability_update.product_id is not None
        or "product_id" in liability_update.model_fields_set
    ):
        # Check if product_id is being explicitly unset (set to None)
        new_product_id = (
            liability_update.product_id
            if "product_id" in liability_update.model_fields_set
            else db_liability.product_id
        )

        validate_liability_data(
            session,
            user_id,
            liability_update.liability_category_id
            if liability_update.liability_category_id is not None
            else db_liability.liability_category_id,
            liability_update.transaction_currency_id
            if liability_update.transaction_currency_id is not None
            else db_liability.transaction_currency_id,
            new_product_id,
        )

    # Update fields
    update_data = liability_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_liability, key, value)

    session.add(db_liability)
    return db_liability


def delete_liability(session: Session, user_id: int, liability_id: int) -> None:
    """Delete a liability."""
    db_liability = get_liability(session, user_id, liability_id)
    session.delete(db_liability)

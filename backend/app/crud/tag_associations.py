from typing import Sequence

from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models import (
    Tag, Income, Transfer, Expense,
    IncomeTag, TransferTag, ExpenseTag
)
from ..schemas import (
    IncomeTagCreate, TransferTagCreate, ExpenseTagCreate,
    BulkIncomeTagCreate, BulkTransferTagCreate, BulkExpenseTagCreate,
    TaggedTransactions, IncomeResponse, TransferResponse, ExpenseResponse
)


# Income Tag operations
def get_income_tags(session: Session, user_id: int, income_id: int) -> Sequence[Tag]:
    """Get all tags associated with a specific income."""
    statement = select(Tag).join(IncomeTag).where(
        Tag.user_id == user_id,
        IncomeTag.income_id == income_id
    )
    tags = session.exec(statement).all()
    return tags


def add_income_tag(
        session: Session,
        user_id: int,
        tag_assoc: IncomeTagCreate
) -> Tag:
    """Add a tag to an income."""
    statement_income = select(Income).where(
        Income.user_id == user_id,
        Income.id == tag_assoc.income_id
    )
    income = session.exec(statement_income).first()

    if not income:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid income"
        )

    # Validate tag
    statement_tag = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id == tag_assoc.tag_id
    )
    tag = session.exec(statement_tag).first()

    if not tag:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid tag"
        )

    # Check if association already exists
    statement_association = select(IncomeTag).where(
        IncomeTag.income_id == tag_assoc.income_id,
        IncomeTag.tag_id == tag_assoc.tag_id
    )
    existing = session.exec(statement_association).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tag is already associated with this income"
        )

    # Create association
    db_assoc = IncomeTag(
        income_id=tag_assoc.income_id,
        tag_id=tag_assoc.tag_id,
        user_id=user_id,
    )
    session.add(db_assoc)
    return tag


def remove_income_tag(
        session: Session,
        user_id: int,
        income_id: int,
        tag_id: int
):
    """Remove a tag from an income."""

    # Validate ownership
    statement_income = select(Income).where(
        Income.user_id == user_id,
        Income.id == income_id
    )
    income = session.exec(statement_income).first()

    if not income:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Income not found"
        )
    statement_tag = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id == tag_id
    )
    tag = session.exec(statement_tag).first()

    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )

    # Find and delete association
    statement_assoc = select(IncomeTag).where(
        IncomeTag.income_id == income_id,
        IncomeTag.tag_id == tag_id
    )
    assoc = session.exec(statement_assoc).first()

    if not assoc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag is not associated with this income"
        )

    session.delete(assoc)


# Transfer Tag operations
def get_transfer_tags(session: Session, user_id: int, transfer_id: int) -> Sequence[Tag]:
    """Get all tags associated with a specific transfer."""
    statement = select(Tag).join(TransferTag).where(
        Tag.user_id == user_id,
        TransferTag.transfer_id == transfer_id
    )
    tags = session.exec(statement).all()
    return tags


def add_transfer_tag(
        session: Session,
        user_id: int,
        tag_assoc: TransferTagCreate
) -> Tag:
    """Add a tag to a transfer."""

    # Validate transfer
    statement_transfer = select(Transfer).where(
        Transfer.user_id == user_id,
        Transfer.id == tag_assoc.transfer_id
    )
    transfer = session.exec(statement_transfer).first()

    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid transfer"
        )

    # Validate tag
    statement_tag = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id == tag_assoc.tag_id
    )
    tag = session.exec(statement_tag).first()

    if not tag:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid tag"
        )

    # Check if association already exists
    statement_assoc = select(TransferTag).where(
        TransferTag.transfer_id == tag_assoc.transfer_id,
        TransferTag.tag_id == tag_assoc.tag_id
    )
    existing = session.exec(statement_assoc).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tag is already associated with this transfer"
        )

    # Create association
    db_assoc = TransferTag(
        transfer_id=tag_assoc.transfer_id,
        tag_id=tag_assoc.tag_id,
        user_id=user_id,

    )
    session.add(db_assoc)
    return tag


def remove_transfer_tag(
        session: Session,
        user_id: int,
        transfer_id: int,
        tag_id: int
):
    """Remove a tag from a transfer."""

    # Validate ownership
    statement_transfer = select(Transfer).where(
        Transfer.user_id == user_id,
        Transfer.id == transfer_id
    )
    transfer = session.exec(statement_transfer).first()

    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transfer not found"
        )

    statement_tag = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id == tag_id
    )
    tag = session.exec(statement_tag).first()

    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )

    # Find and delete association
    statement_assoc = select(TransferTag).where(
        TransferTag.transfer_id == transfer_id,
        TransferTag.tag_id == tag_id
    )
    assoc = session.exec(statement_assoc).first()

    if not assoc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag is not associated with this transfer"
        )

    session.delete(assoc)


# Expense Tag operations
def get_expense_tags(session: Session, user_id: int, expense_id: int) -> Sequence[Tag]:
    """Get all tags associated with a specific expense."""
    statement = select(Tag).join(ExpenseTag).where(
        Tag.user_id == user_id,
        ExpenseTag.expense_id == expense_id
    )
    tags = session.exec(statement).all()
    return tags


def add_expense_tag(
        session: Session,
        user_id: int,
        tag_assoc: ExpenseTagCreate
) -> Tag:
    """Add a tag to an expense."""

    # Validate expense
    statement_expense = select(Expense).where(
        Expense.user_id == user_id,
        Expense.id == tag_assoc.expense_id
    )
    expense = session.exec(statement_expense).first()

    if not expense:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense"
        )

    # Validate tag
    statement_tag = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id == tag_assoc.tag_id
    )
    tag = session.exec(statement_tag).first()

    if not tag:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid tag"
        )

    # Check if association already exists
    statement_assoc = select(ExpenseTag).where(
        ExpenseTag.expense_id == tag_assoc.expense_id,
        ExpenseTag.tag_id == tag_assoc.tag_id
    )
    existing = session.exec(statement_assoc).first()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tag is already associated with this expense"
        )

    # Create association
    db_assoc = ExpenseTag(
        expense_id=tag_assoc.expense_id,
        tag_id=tag_assoc.tag_id,
        user_id=user_id,
    )
    session.add(db_assoc)
    return tag


def remove_expense_tag(
        session: Session,
        user_id: int,
        expense_id: int,
        tag_id: int
):
    """Remove a tag from an expense."""

    # Validate ownership
    statement_expense = select(Expense).where(
        Expense.user_id == user_id,
        Expense.id == expense_id
    )
    expense = session.exec(statement_expense).first()

    if not expense:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense not found"
        )

    statement_tag = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id == tag_id
    )
    tag = session.exec(statement_tag).first()

    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )

    # Find and delete association
    statement_assoc = select(ExpenseTag).where(
        ExpenseTag.expense_id == expense_id,
        ExpenseTag.tag_id == tag_id
    )
    assoc = session.exec(statement_assoc).first()

    if not assoc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag is not associated with this expense"
        )

    session.delete(assoc)


# Bulk operations
def add_income_tags_bulk(
        session: Session,
        user_id: int,
        bulk_tag_assoc: BulkIncomeTagCreate
) -> Sequence[Tag]:
    """Add multiple tags to an income."""
    # Validate income
    statement_income = select(Income).where(
        Income.user_id == user_id,
        Income.id == bulk_tag_assoc.income_id
    )
    income = session.exec(statement_income).first()

    if not income:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid income"
        )

    # Get all tags and validate ownership
    statement_tags = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id.in_(bulk_tag_assoc.tag_ids)  # type: ignore[union-attr,attr-defined]
    )
    tags = session.exec(statement_tags).all()

    if len(tags) != len(bulk_tag_assoc.tag_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more invalid tags"
        )

    # Get existing associations
    statement_assocs = select(IncomeTag).where(
        IncomeTag.income_id == bulk_tag_assoc.income_id,
        IncomeTag.tag_id.in_(bulk_tag_assoc.tag_ids)  # type: ignore[union-attr,attr-defined]
    )
    existing = session.exec(statement_assocs).all()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more tags are already associated with this income"
        )

    # Create associations
    for tag in tags:
        db_assoc = IncomeTag(
            user_id=user_id,
            income_id=bulk_tag_assoc.income_id,
            tag_id=tag.id
        )
        session.add(db_assoc)

    return tags


def add_transfer_tags_bulk(
        session: Session,
        user_id: int,
        bulk_tag_assoc: BulkTransferTagCreate
) -> Sequence[Tag]:
    """Add multiple tags to a transfer."""

    # Validate transfer
    statement_transfer = select(Transfer).where(
        Transfer.user_id == user_id,
        Transfer.id == bulk_tag_assoc.transfer_id
    )
    transfer = session.exec(statement_transfer).first()

    if not transfer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid transfer"
        )

    # Get all tags and validate ownership
    statement_tags = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id.in_(bulk_tag_assoc.tag_ids)  # type: ignore[union-attr,attr-defined]
    )
    tags = session.exec(statement_tags).all()

    if len(tags) != len(bulk_tag_assoc.tag_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more invalid tags"
        )

    # Get existing associations
    statment_assocs = select(TransferTag).where(
        TransferTag.transfer_id == bulk_tag_assoc.transfer_id,
        TransferTag.tag_id.in_(bulk_tag_assoc.tag_ids)  # type: ignore[union-attr,attr-defined]
    )
    existing = session.exec(statment_assocs).all()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more tags are already associated with this transfer"
        )

    # Create associations
    for tag in tags:
        db_assoc = TransferTag(
            user_id=user_id,
            transfer_id=bulk_tag_assoc.transfer_id,
            tag_id=tag.id
        )
        session.add(db_assoc)

    return tags


def add_expense_tags_bulk(
        session: Session,
        user_id: int,
        bulk_tag_assoc: BulkExpenseTagCreate
) -> Sequence[Tag]:
    """Add multiple tags to an expense."""

    # Validate expense
    statement_expense = select(Expense).where(
        Expense.user_id == user_id,
        Expense.id == bulk_tag_assoc.expense_id
    )
    expense = session.exec(statement_expense).first()

    if not expense:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense"
        )

    # Get all tags and validate ownership
    statement_tags = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id.in_(bulk_tag_assoc.tag_ids)  # type: ignore[union-attr,attr-defined]
    )
    tags = session.exec(statement_tags).all()

    if len(tags) != len(bulk_tag_assoc.tag_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more invalid tags"
        )

    # Get existing associations
    statement_assocs = select(ExpenseTag).where(
        ExpenseTag.expense_id == bulk_tag_assoc.expense_id,
        ExpenseTag.tag_id.in_(bulk_tag_assoc.tag_ids)  # type: ignore[union-attr,attr-defined]
    )
    existing = session.exec(statement_assocs).all()

    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more tags are already associated with this expense"
        )

    # Create associations
    for tag in tags:
        db_assoc = ExpenseTag(
            user_id=user_id,
            expense_id=bulk_tag_assoc.expense_id,
            tag_id=tag.id
        )
        session.add(db_assoc)

    return tags


# Transaction retrieval by tag
def get_transactions_by_tag(
        session: Session,
        user_id: int,
        tag_id: int
) -> TaggedTransactions:
    """Get all transactions associated with a specific tag."""

    # Validate tag ownership
    statement_tag = select(Tag).where(
        Tag.user_id == user_id,
        Tag.id == tag_id
    )
    tag = session.exec(statement_tag).first()

    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )

    # Get incomes with this tag
    statement_incomes = select(Income).join(IncomeTag).where(
        Income.user_id == user_id,
        IncomeTag.tag_id == tag_id
    )
    incomes = session.exec(statement_incomes).all()

    # Get transfers with this tag
    statement_transfers = select(Transfer).join(TransferTag).where(
        Transfer.user_id == user_id,
        TransferTag.tag_id == tag_id
    )
    transfers = session.exec(statement_transfers).all()

    # Get expenses with this tag
    statement_expenses = select(Expense).join(ExpenseTag).where(
        Expense.user_id == user_id,
        ExpenseTag.tag_id == tag_id
    )
    expenses = session.exec(statement_expenses).all()

    return TaggedTransactions(
        incomes=[IncomeResponse.model_validate(inc) for inc in incomes],
        transfers=[TransferResponse.model_validate(t) for t in transfers],
        expenses=[ExpenseResponse.model_validate(e) for e in expenses]
    )

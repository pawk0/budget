from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from ..database import get_session
from ..dependencies import get_valid_user_id
from ..schemas import (
    ExpenseCreate, ExpenseResponse, ExpenseUpdate,
    ExpenseItemCreate, ExpenseItemResponse, ExpenseItemUpdate,
    ExpensePaymentSplitCreate, ExpensePaymentSplitResponse, ExpensePaymentSplitUpdate
)
from ..crud import (
    expense as expense_crud,
    expense_item as expense_item_crud,
    expense_payment_split as expense_payment_split_crud
)
from ..utils import transactional_session

router = APIRouter(
    prefix="/expenses",
    tags=["expenses"]
)


# Expense routes
@router.get("/{expense_id}", response_model=ExpenseResponse)
async def get_expense(
        expense_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific expense by ID."""
    return expense_crud.get_expense(session, user_id, expense_id)


@router.get("", response_model=list[ExpenseResponse])
async def get_expenses(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all expenses for the current user."""
    return expense_crud.get_expenses(session, user_id)


@router.post("", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
async def create_expense(
        expense: ExpenseCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new expense."""
    with transactional_session(session, error_message="Failed to create Expense"):
        db_item = expense_crud.create_expense(session, user_id, expense)
    session.refresh(db_item)
    return db_item


@router.patch("/{expense_id}", response_model=ExpenseResponse)
async def update_expense(
        expense_id: int,
        expense_update: ExpenseUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update an expense."""
    with transactional_session(session, error_message="Failed to update Expense"):
        db_item = expense_crud.update_expense(
            session,
            user_id,
            expense_id,
            expense_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_expense(
        expense_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete an expense."""
    with transactional_session(session, error_message="Failed to delete Expense"):
        expense_crud.delete_expense(session, user_id, expense_id)


# Expense Item routes
@router.get("/{expense_id}/items", response_model=list[ExpenseItemResponse])
async def get_expense_items(
        expense_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all items for a specific expense."""
    return expense_item_crud.get_expense_items(session, user_id, expense_id)


@router.post("/items", response_model=ExpenseItemResponse, status_code=status.HTTP_201_CREATED)
async def create_expense_item(
        item: ExpenseItemCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new expense item."""
    with transactional_session(session, error_message="Failed to create Expense Item"):
        db_item = expense_item_crud.create_expense_item(session, user_id, item)
    session.refresh(db_item)
    return db_item


@router.patch("/items/{item_id}", response_model=ExpenseItemResponse)
async def update_expense_item(
        item_id: int,
        item_update: ExpenseItemUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update an expense item."""
    with transactional_session(session, error_message="Failed to update Expense Item"):
        db_item = expense_item_crud.update_expense_item(
            session,
            user_id,
            item_id,
            item_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_expense_item(
        item_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete an expense item."""
    with transactional_session(session, error_message="Failed to delete Expense Item"):
        expense_item_crud.delete_expense_item(session, user_id, item_id)


# Expense Payment Split routes
@router.get("/{expense_id}/payment-splits", response_model=list[ExpensePaymentSplitResponse])
async def get_expense_payment_splits(
        expense_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all payment splits for a specific expense."""
    return expense_payment_split_crud.get_expense_payment_splits(session, user_id, expense_id)


@router.post("/payment-splits", response_model=ExpensePaymentSplitResponse, status_code=status.HTTP_201_CREATED)
async def create_expense_payment_split(
        split: ExpensePaymentSplitCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new expense payment split."""
    with transactional_session(session, error_message="Failed to create Expense Payment Split"):
        db_item = expense_payment_split_crud.create_expense_payment_split(session, user_id, split)
    session.refresh(db_item)
    return db_item


@router.patch("/payment-splits/{split_id}", response_model=ExpensePaymentSplitResponse)
async def update_expense_payment_split(
        split_id: int,
        split_update: ExpensePaymentSplitUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update an expense payment split."""
    with transactional_session(session, error_message="Failed to update Expense Payment Split"):
        db_item = expense_payment_split_crud.update_expense_payment_split(
            session,
            user_id,
            split_id,
            split_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/payment-splits/{split_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_expense_payment_split(
        split_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
) -> None:
    """Delete an expense payment split."""
    with transactional_session(session, error_message="Failed to delete Expense Payment Split"):
        expense_payment_split_crud.delete_expense_payment_split(session, user_id, split_id)

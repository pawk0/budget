from typing import Annotated

from fastapi import APIRouter, Query, status

from ...crud import expense_items as expense_item_crud
from ...crud import expense_payment_splits as expense_payment_split_crud
from ...crud import expenses as expense_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.expense import (
    ExpenseCreate,
    ExpenseItemCreate,
    ExpenseItemResponse,
    ExpenseItemUpdate,
    ExpenseListQuery,
    ExpensePage,
    ExpensePaymentSplitCreate,
    ExpensePaymentSplitResponse,
    ExpensePaymentSplitUpdate,
    ExpenseResponse,
    ExpenseUpdate,
)
from ...utils import commit, commit_and_refresh

router = APIRouter(prefix="/expenses", tags=["expenses"])


# Expense routes
@router.get("/{expense_id}", response_model=ExpenseResponse)
def get_expense(expense_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific expense by ID."""
    return expense_crud.get_expense(session, user_id, expense_id)


@router.get("", response_model=ExpensePage)
def get_expenses(query: Annotated[ExpenseListQuery, Query()], user_id: UserIdDep, session: SessionDep):
    """List the current user's expenses a page at a time, newest first unless `order` says otherwise.

    The parameters filter the list; `total` counts the matching expenses on all pages.
    """
    return expense_crud.get_expenses(session, user_id, query)


@router.post("", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
def create_expense(expense: ExpenseCreate, user_id: UserIdDep, session: SessionDep):
    """Create an expense, with any of its tags, items and payment splits: all of them are stored, or none."""
    db_item = expense_crud.create_expense(session, user_id, expense)
    return commit_and_refresh(session, db_item)


@router.patch("/{expense_id}", response_model=ExpenseResponse)
def update_expense(
    expense_id: int,
    expense_update: ExpenseUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update an expense."""
    db_item = expense_crud.update_expense(session, user_id, expense_id, expense_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense(expense_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete an expense."""
    expense_crud.delete_expense(session, user_id, expense_id)
    commit(session)


# Expense Item routes
@router.get("/{expense_id}/items/{item_id}", response_model=ExpenseItemResponse)
def get_expense_item(expense_id: int, item_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific item of an expense."""
    return expense_item_crud.get_expense_item(session, user_id, expense_id, item_id)


@router.get("/{expense_id}/items", response_model=list[ExpenseItemResponse])
def get_expense_items(expense_id: int, user_id: UserIdDep, session: SessionDep):
    """Get all items for a specific expense."""
    return expense_item_crud.get_expense_items(session, user_id, expense_id)


@router.post("/{expense_id}/items", response_model=ExpenseItemResponse, status_code=status.HTTP_201_CREATED)
def create_expense_item(
    expense_id: int,
    item: ExpenseItemCreate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Create a new expense item."""
    db_item = expense_item_crud.create_expense_item(session, user_id, expense_id, item)
    return commit_and_refresh(session, db_item)


@router.patch("/{expense_id}/items/{item_id}", response_model=ExpenseItemResponse)
def update_expense_item(
    item_id: int,
    expense_id: int,
    item_update: ExpenseItemUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update an expense item."""
    db_item = expense_item_crud.update_expense_item(session, user_id, expense_id, item_id, item_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{expense_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense_item(item_id: int, expense_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete an expense item."""
    expense_item_crud.delete_expense_item(session, user_id, expense_id, item_id)
    commit(session)


# Expense Payment Split routes
@router.get("/{expense_id}/payment-splits/{split_id}", response_model=ExpensePaymentSplitResponse)
def get_expense_payment_split(
    expense_id: int,
    split_id: int,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Get a specific payment split of an expense."""
    return expense_payment_split_crud.get_expense_payment_split(session, user_id, expense_id, split_id)


@router.get("/{expense_id}/payment-splits", response_model=list[ExpensePaymentSplitResponse])
def get_expense_payment_splits(expense_id: int, user_id: UserIdDep, session: SessionDep):
    """Get all payment splits for a specific expense."""
    return expense_payment_split_crud.get_expense_payment_splits(session, user_id, expense_id)


@router.post(
    "/{expense_id}/payment-splits", response_model=ExpensePaymentSplitResponse, status_code=status.HTTP_201_CREATED
)
def create_expense_payment_split(
    split: ExpensePaymentSplitCreate,
    expense_id: int,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Create a new expense payment split."""
    db_item = expense_payment_split_crud.create_expense_payment_split(session, user_id, expense_id, split)
    return commit_and_refresh(session, db_item)


@router.patch("/{expense_id}/payment-splits/{split_id}", response_model=ExpensePaymentSplitResponse)
def update_expense_payment_split(
    split_update: ExpensePaymentSplitUpdate,
    split_id: int,
    expense_id: int,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update an expense payment split."""
    db_item = expense_payment_split_crud.update_expense_payment_split(
        session, user_id, expense_id, split_id, split_update
    )
    return commit_and_refresh(session, db_item)


@router.delete("/{expense_id}/payment-splits/{split_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense_payment_split(split_id: int, expense_id: int, user_id: UserIdDep, session: SessionDep) -> None:
    """Delete an expense payment split."""
    expense_payment_split_crud.delete_expense_payment_split(session, user_id, expense_id, split_id)
    commit(session)

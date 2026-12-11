from typing import Annotated

from fastapi import APIRouter, Query, status

from ...crud import incomes as income_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.income import IncomeCreate, IncomeListQuery, IncomePage, IncomeResponse, IncomeUpdate
from ...utils import commit, commit_and_refresh

router = APIRouter(prefix="/incomes", tags=["incomes"])


@router.get("/{income_id}", response_model=IncomeResponse)
def get_income(income_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific income by ID."""
    return income_crud.get_income(session, user_id, income_id)


@router.get("", response_model=IncomePage)
def get_incomes(query: Annotated[IncomeListQuery, Query()], user_id: UserIdDep, session: SessionDep):
    """List the current user's incomes a page at a time, newest first unless `order` says otherwise.

    The parameters filter the list; `total` counts the matching incomes on all pages.
    """
    return income_crud.get_incomes(session, user_id, query)


@router.post("", response_model=IncomeResponse, status_code=status.HTTP_201_CREATED)
def create_income(income: IncomeCreate, user_id: UserIdDep, session: SessionDep):
    """Create an income, with any of its tags: all of them are stored, or none."""
    db_item = income_crud.create_income(session, user_id, income)
    return commit_and_refresh(session, db_item)


@router.patch("/{income_id}", response_model=IncomeResponse)
def update_income(
    income_id: int,
    income_update: IncomeUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update an income."""
    db_item = income_crud.update_income(session, user_id, income_id, income_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{income_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_income(income_id: int, user_id: UserIdDep, session: SessionDep) -> None:
    """Delete an income."""
    income_crud.delete_income(session, user_id, income_id)
    commit(session)

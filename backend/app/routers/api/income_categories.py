from fastapi import APIRouter, status

from ...crud import income_categories as income_category_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.income_category import IncomeCategoryCreate, IncomeCategoryResponse, IncomeCategoryUpdate
from ...utils import commit, commit_and_refresh
from .errors import IN_USE

router = APIRouter(prefix="/income-categories", tags=["income categories"])


@router.get("/{category_id}", response_model=IncomeCategoryResponse)
def get_income_category(category_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific income category by ID."""
    return income_category_crud.get_income_category(session, user_id, category_id)


@router.get("", response_model=list[IncomeCategoryResponse])
def get_income_categories(user_id: UserIdDep, session: SessionDep):
    """Get all income categories for the current user."""
    return income_category_crud.get_income_categories(session, user_id)


@router.post("", response_model=IncomeCategoryResponse, status_code=status.HTTP_201_CREATED)
def create_income_category(category: IncomeCategoryCreate, user_id: UserIdDep, session: SessionDep):
    """Create a new income category."""
    db_item = income_category_crud.create_income_category(session, user_id, category)
    return commit_and_refresh(session, db_item)


@router.patch("/{category_id}", response_model=IncomeCategoryResponse)
def update_income_category(
    category_id: int,
    category_update: IncomeCategoryUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update an income category."""
    db_item = income_category_crud.update_income_category(session, user_id, category_id, category_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT, responses=IN_USE)
def delete_income_category(category_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete an income category."""
    income_category_crud.delete_income_category(session, user_id, category_id)
    commit(session)

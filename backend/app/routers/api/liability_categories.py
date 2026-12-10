from fastapi import APIRouter, status

from ...crud import liability_categories as liability_category_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.liability_category import LiabilityCategoryCreate, LiabilityCategoryResponse, LiabilityCategoryUpdate
from ...utils import commit, commit_and_refresh
from .errors import IN_USE

router = APIRouter(prefix="/liability-categories", tags=["liability categories"])


@router.get("/{category_id}", response_model=LiabilityCategoryResponse)
def get_liability_category(category_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific liability category by ID."""
    return liability_category_crud.get_liability_category(session, user_id, category_id)


@router.get("", response_model=list[LiabilityCategoryResponse])
def get_liability_categories(user_id: UserIdDep, session: SessionDep):
    """Get all liability categories for the current user."""
    return liability_category_crud.get_liability_categories(session, user_id)


@router.post("", response_model=LiabilityCategoryResponse, status_code=status.HTTP_201_CREATED)
def create_liability_category(
    category: LiabilityCategoryCreate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Create a new liability category."""
    db_item = liability_category_crud.create_liability_category(session, user_id, category)
    return commit_and_refresh(session, db_item)


@router.patch("/{category_id}", response_model=LiabilityCategoryResponse)
def update_liability_category(
    category_id: int,
    category_update: LiabilityCategoryUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a liability category."""
    db_item = liability_category_crud.update_liability_category(session, user_id, category_id, category_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT, responses=IN_USE)
def delete_liability_category(category_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete a liability category."""
    liability_category_crud.delete_liability_category(session, user_id, category_id)
    commit(session)

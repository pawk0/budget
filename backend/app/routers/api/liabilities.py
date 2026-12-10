from fastapi import APIRouter, status

from ...crud import liabilities as liability_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.liability import LiabilityCreate, LiabilityResponse, LiabilityUpdate
from ...utils import commit, commit_and_refresh

router = APIRouter(prefix="/liabilities", tags=["liabilities"])


@router.get("/{liability_id}", response_model=LiabilityResponse)
def get_liability(liability_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific liability by ID."""
    return liability_crud.get_liability(session, user_id, liability_id)


@router.get("", response_model=list[LiabilityResponse])
def get_liabilities(user_id: UserIdDep, session: SessionDep):
    """Get all liabilities for the current user."""
    return liability_crud.get_liabilities(session, user_id)


@router.post("", response_model=LiabilityResponse, status_code=status.HTTP_201_CREATED)
def create_liability(liability: LiabilityCreate, user_id: UserIdDep, session: SessionDep):
    """Create a new liability."""
    db_item = liability_crud.create_liability(session, user_id, liability)
    return commit_and_refresh(session, db_item)


@router.patch("/{liability_id}", response_model=LiabilityResponse)
def update_liability(
    liability_id: int,
    liability_update: LiabilityUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a liability."""
    db_item = liability_crud.update_liability(session, user_id, liability_id, liability_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{liability_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_liability(liability_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete a liability."""
    liability_crud.delete_liability(session, user_id, liability_id)
    commit(session)

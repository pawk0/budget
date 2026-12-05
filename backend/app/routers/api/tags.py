from fastapi import APIRouter, status

from ...crud import tag_associations as tag_assoc_crud
from ...crud import tags as tag_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas import (
    ExpenseTagResponse,
    IncomeTagResponse,
    TagCreate,
    TagResponse,
    TagUpdate,
    TransferTagResponse,
)
from ...utils import commit, commit_and_refresh

router = APIRouter(tags=["tags"])


@router.get("/tags/{tag_id}", response_model=TagResponse)
def get_tag(tag_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific tag by ID."""
    return tag_crud.get_tag(session, user_id, tag_id)


# Tag routes
@router.get("/tags", response_model=list[TagResponse])
def get_tags(user_id: UserIdDep, session: SessionDep):
    """Get all tags for the current user."""
    return tag_crud.get_tags(session, user_id)


@router.post("/tags", response_model=TagResponse, status_code=status.HTTP_201_CREATED)
def create_tag(tag: TagCreate, user_id: UserIdDep, session: SessionDep):
    """Create a new tag."""
    db_item = tag_crud.create_tag(session, user_id, tag)
    return commit_and_refresh(session, db_item)


@router.patch("/tags/{tag_id}", response_model=TagResponse)
def update_tag(
    tag_id: int,
    tag_update: TagUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a tag."""
    db_item = tag_crud.update_tag(session, user_id, tag_id, tag_update)
    return commit_and_refresh(session, db_item)


@router.delete("/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(tag_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete a tag."""
    tag_crud.delete_tag(session, user_id, tag_id)
    commit(session)


# Income Tag routes
@router.get("/incomes/{income_id}/tags/{tag_assoc_id}", response_model=IncomeTagResponse)
def get_income_tag(
    tag_assoc_id: int,
    income_id: int,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Get a single tag association by its unique ID."""
    return tag_assoc_crud.get_income_tag(session, user_id, income_id, tag_assoc_id)


@router.get("/incomes/{income_id}/tags", response_model=list[IncomeTagResponse])
def get_income_tags(income_id: int, user_id: UserIdDep, session: SessionDep):
    """Get all income tags associations for a specific income."""
    return tag_assoc_crud.get_income_tags(session, user_id, income_id)


@router.post(
    "/incomes/{income_id}/tags/{tag_id}", response_model=IncomeTagResponse, status_code=status.HTTP_201_CREATED
)
def add_income_tag(tag_id: int, income_id: int, user_id: UserIdDep, session: SessionDep):
    """Add a tag association to an income."""
    db_item = tag_assoc_crud.add_income_tag(session, user_id, income_id, tag_id)
    return commit_and_refresh(session, db_item)


@router.delete("/incomes/{income_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_income_tag(tag_id: int, income_id: int, user_id: UserIdDep, session: SessionDep):
    """Remove a tag from an income."""
    tag_assoc_crud.remove_income_tag(session, user_id, income_id, tag_id)
    commit(session)


# Transfer Tag routes


@router.get("/transfers/{transfer_id}/tags/{tag_id}", response_model=TransferTagResponse)
def get_transfer_tag(tag_id: int, transfer_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a single tag association."""
    return tag_assoc_crud.get_transfer_tag(session, user_id, transfer_id, tag_id)


@router.get("/transfers/{transfer_id}/tags", response_model=list[TransferTagResponse])
def get_transfer_tags(transfer_id: int, user_id: UserIdDep, session: SessionDep):
    """Get all tags for a specific transfer."""
    return tag_assoc_crud.get_transfer_tags(session, user_id, transfer_id)


@router.post(
    "/transfers/{transfer_id}/tags/{tag_id}", response_model=TransferTagResponse, status_code=status.HTTP_201_CREATED
)
def add_transfer_tag(tag_id: int, transfer_id: int, user_id: UserIdDep, session: SessionDep):
    """Add a tag to a transfer."""
    db_item = tag_assoc_crud.add_transfer_tag(session, user_id, transfer_id, tag_id)
    return commit_and_refresh(session, db_item)


@router.delete("/transfers/{transfer_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_transfer_tag(transfer_id: int, tag_id: int, user_id: UserIdDep, session: SessionDep):
    """Remove a tag from a transfer."""
    tag_assoc_crud.remove_transfer_tag(session, user_id, transfer_id, tag_id)
    commit(session)


# Expense Tag routes
@router.get("/expenses/{expense_id}/tags/{tag_id}", response_model=ExpenseTagResponse)
def get_expense_tag(tag_id: int, expense_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a single tag association."""
    return tag_assoc_crud.get_expense_tag(session, user_id, expense_id, tag_id)


@router.get("/expenses/{expense_id}/tags", response_model=list[ExpenseTagResponse])
def get_expense_tags(expense_id: int, user_id: UserIdDep, session: SessionDep):
    """Get all tags for a specific expense."""
    return tag_assoc_crud.get_expense_tags(session, user_id, expense_id)


@router.post(
    "/expenses/{expense_id}/tags/{tag_id}", response_model=ExpenseTagResponse, status_code=status.HTTP_201_CREATED
)
def add_expense_tag(tag_id: int, expense_id: int, user_id: UserIdDep, session: SessionDep):
    """Add a tag to an expense."""
    db_item = tag_assoc_crud.add_expense_tag(session, user_id, expense_id, tag_id)
    return commit_and_refresh(session, db_item)


@router.delete("/expenses/{expense_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_expense_tag(expense_id: int, tag_id: int, user_id: UserIdDep, session: SessionDep):
    """Remove a tag from an expense."""
    tag_assoc_crud.remove_expense_tag(session, user_id, expense_id, tag_id)
    commit(session)

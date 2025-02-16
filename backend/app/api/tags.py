from typing import List, Annotated
from fastapi import APIRouter, Depends, status
from sqlmodel import Session
from ..database import get_session
from ..models.models import User
from ..schemas.schemas import (
    TagCreate, TagResponse, TagUpdate,
    IncomeTagCreate, TransferTagCreate, ExpenseTagCreate,
    BulkIncomeTagCreate, BulkTransferTagCreate, BulkExpenseTagCreate,
    TaggedTransactions
)
from ..security import get_current_user
from ..crud import (
    tag as tag_crud,
    tag_associations as tag_assoc_crud
)

router = APIRouter(
    prefix="/tags",
    tags=["tags"]
)

# Tag routes
@router.get("", response_model=List[TagResponse])
async def get_tags(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> List[TagResponse]:
    """Get all tags for the current user."""
    return tag_crud.get_tags(session, current_user.id)

@router.get("/{tag_id}", response_model=TagResponse)
async def get_tag(
    tag_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> TagResponse:
    """Get a specific tag by ID."""
    return tag_crud.get_tag(session, current_user.id, tag_id)

@router.post("", response_model=TagResponse, status_code=status.HTTP_201_CREATED)
async def create_tag(
    tag: TagCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> TagResponse:
    """Create a new tag."""
    return tag_crud.create_tag(session, current_user.id, tag)

@router.patch("/{tag_id}", response_model=TagResponse)
async def update_tag(
    tag_id: int,
    tag_update: TagUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> TagResponse:
    """Update a tag."""
    return tag_crud.update_tag(session, current_user.id, tag_id, tag_update)

@router.delete("/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tag(
    tag_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> None:
    """Delete a tag."""
    tag_crud.delete_tag(session, current_user.id, tag_id)

# Income Tag routes
@router.get("/income/{income_id}", response_model=List[TagResponse])
async def get_income_tags(
    income_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> List[TagResponse]:
    """Get all tags for a specific income."""
    return tag_assoc_crud.get_income_tags(session, current_user.id, income_id)

@router.post("/income", response_model=TagResponse, status_code=status.HTTP_201_CREATED)
async def add_income_tag(
    tag_assoc: IncomeTagCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> TagResponse:
    """Add a tag to an income."""
    return tag_assoc_crud.add_income_tag(session, current_user.id, tag_assoc)

@router.delete("/income/{income_id}/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_income_tag(
    income_id: int,
    tag_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> None:
    """Remove a tag from an income."""
    tag_assoc_crud.remove_income_tag(session, current_user.id, income_id, tag_id)

# Transfer Tag routes
@router.get("/transfer/{transfer_id}", response_model=List[TagResponse])
async def get_transfer_tags(
    transfer_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> List[TagResponse]:
    """Get all tags for a specific transfer."""
    return tag_assoc_crud.get_transfer_tags(session, current_user.id, transfer_id)

@router.post("/transfer", response_model=TagResponse, status_code=status.HTTP_201_CREATED)
async def add_transfer_tag(
    tag_assoc: TransferTagCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> TagResponse:
    """Add a tag to a transfer."""
    return tag_assoc_crud.add_transfer_tag(session, current_user.id, tag_assoc)

@router.delete("/transfer/{transfer_id}/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_transfer_tag(
    transfer_id: int,
    tag_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> None:
    """Remove a tag from a transfer."""
    tag_assoc_crud.remove_transfer_tag(session, current_user.id, transfer_id, tag_id)

# Expense Tag routes
@router.get("/expense/{expense_id}", response_model=List[TagResponse])
async def get_expense_tags(
    expense_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> List[TagResponse]:
    """Get all tags for a specific expense."""
    return tag_assoc_crud.get_expense_tags(session, current_user.id, expense_id)

@router.post("/expense", response_model=TagResponse, status_code=status.HTTP_201_CREATED)
async def add_expense_tag(
    tag_assoc: ExpenseTagCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> TagResponse:
    """Add a tag to an expense."""
    return tag_assoc_crud.add_expense_tag(session, current_user.id, tag_assoc)

@router.delete("/expense/{expense_id}/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_expense_tag(
    expense_id: int,
    tag_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> None:
    """Remove a tag from an expense."""
    tag_assoc_crud.remove_expense_tag(session, current_user.id, expense_id, tag_id)

# Get transactions by tag
@router.get("/{tag_id}/transactions", response_model=TaggedTransactions)
async def get_transactions_by_tag(
    tag_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> TaggedTransactions:
    """Get all transactions associated with a specific tag."""
    return tag_assoc_crud.get_transactions_by_tag(session, current_user.id, tag_id)

# Bulk tag operations
@router.post("/income/bulk", response_model=List[TagResponse], status_code=status.HTTP_201_CREATED)
async def add_income_tags_bulk(
    bulk_tag_assoc: BulkIncomeTagCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> List[TagResponse]:
    """Add multiple tags to an income."""
    return tag_assoc_crud.add_income_tags_bulk(session, current_user.id, bulk_tag_assoc)

@router.post("/transfer/bulk", response_model=List[TagResponse], status_code=status.HTTP_201_CREATED)
async def add_transfer_tags_bulk(
    bulk_tag_assoc: BulkTransferTagCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> List[TagResponse]:
    """Add multiple tags to a transfer."""
    return tag_assoc_crud.add_transfer_tags_bulk(session, current_user.id, bulk_tag_assoc)

@router.post("/expense/bulk", response_model=List[TagResponse], status_code=status.HTTP_201_CREATED)
async def add_expense_tags_bulk(
    bulk_tag_assoc: BulkExpenseTagCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
) -> List[TagResponse]:
    """Add multiple tags to an expense."""
    return tag_assoc_crud.add_expense_tags_bulk(session, current_user.id, bulk_tag_assoc) 
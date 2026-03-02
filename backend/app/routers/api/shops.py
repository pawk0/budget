from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import ShopCreate, ShopResponse, ShopUpdate
from backend.app.crud import shops as shop_crud
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/shops",
    tags=["shops"]
)


@router.get("/{shop_id}", response_model=ShopResponse)
def get_shop(
        shop_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific shop by ID."""
    return shop_crud.get_shop(session, user_id, shop_id)


@router.get("", response_model=list[ShopResponse])
def get_shops(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all shops for the current user."""
    return shop_crud.get_shops(session, user_id)


@router.post("", response_model=ShopResponse, status_code=status.HTTP_201_CREATED)
def create_shop(
        shop: ShopCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new shop."""
    with transactional_session(session, error_message="Failed to create Shop"):
        db_item = shop_crud.create_shop(session, user_id, shop)
    session.refresh(db_item)
    return db_item


@router.patch("/{shop_id}", response_model=ShopResponse)
def update_shop(
        shop_id: int,
        shop_update: ShopUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update a shop."""
    with transactional_session(session, error_message="Failed to update Shop"):
        db_item = shop_crud.update_shop(session, user_id, shop_id, shop_update)
    session.refresh(db_item)
    return db_item


@router.delete("/{shop_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_shop(
        shop_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete a shop."""
    with transactional_session(session, error_message="Failed to delete Shop"):
        shop_crud.delete_shop(session, user_id, shop_id)

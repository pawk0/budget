from typing import List, Annotated
from fastapi import APIRouter, Depends, status
from ..database import SessionDep
from ..models.models import User
from ..schemas import ShopCreate, ShopResponse, ShopUpdate
from ..security import get_current_user
from ..crud import shop as shop_crud

router = APIRouter(
    prefix="/shops",
    tags=["shops"]
)

@router.get("", response_model=List[ShopResponse])
async def get_shops(
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
) -> List[ShopResponse]:
    """Get all shops for the current user."""
    return shop_crud.get_shops(session, current_user.id)

@router.get("/{shop_id}", response_model=ShopResponse)
async def get_shop(
    shop_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
) -> ShopResponse:
    """Get a specific shop by ID."""
    return shop_crud.get_shop(session, current_user.id, shop_id)

@router.post("", response_model=ShopResponse, status_code=status.HTTP_201_CREATED)
async def create_shop(
    shop: ShopCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
) -> ShopResponse:
    """Create a new shop."""
    return shop_crud.create_shop(session, current_user.id, shop)

@router.patch("/{shop_id}", response_model=ShopResponse)
async def update_shop(
    shop_id: int,
    shop_update: ShopUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
) -> ShopResponse:
    """Update a shop."""
    return shop_crud.update_shop(session, current_user.id, shop_id, shop_update)

@router.delete("/{shop_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_shop(
    shop_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: SessionDep
) -> None:
    """Delete a shop."""
    shop_crud.delete_shop(session, current_user.id, shop_id) 
from typing import Annotated

from fastapi import APIRouter, Query, status

from ...crud import shops as shop_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.page import NameSearchQuery
from ...schemas.shop import ShopCreate, ShopResponse, ShopUpdate
from ...utils import commit, commit_and_refresh
from .errors import IN_USE

router = APIRouter(prefix="/shops", tags=["shops"])


@router.get("/{shop_id}", response_model=ShopResponse)
def get_shop(shop_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific shop by ID."""
    return shop_crud.get_shop(session, user_id, shop_id)


@router.get("", response_model=list[ShopResponse])
def get_shops(query: Annotated[NameSearchQuery, Query()], user_id: UserIdDep, session: SessionDep):
    """List the current user's shops by name, or search them with `q`, e.g. to autocomplete one."""
    return shop_crud.get_shops(session, user_id, query)


@router.post("", response_model=ShopResponse, status_code=status.HTTP_201_CREATED)
def create_shop(shop: ShopCreate, user_id: UserIdDep, session: SessionDep):
    """Create a new shop."""
    db_item = shop_crud.create_shop(session, user_id, shop)
    return commit_and_refresh(session, db_item)


@router.patch("/{shop_id}", response_model=ShopResponse)
def update_shop(
    shop_id: int,
    shop_update: ShopUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a shop."""
    db_item = shop_crud.update_shop(session, user_id, shop_id, shop_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{shop_id}", status_code=status.HTTP_204_NO_CONTENT, responses=IN_USE)
def delete_shop(shop_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete a shop."""
    shop_crud.delete_shop(session, user_id, shop_id)
    commit(session)

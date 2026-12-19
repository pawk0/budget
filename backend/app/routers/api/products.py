from typing import Annotated

from fastapi import APIRouter, Query, status

from ...crud import products as product_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.page import NameSearchQuery
from ...schemas.product import ProductCreate, ProductResponse, ProductUpdate
from ...utils import commit, commit_and_refresh
from .errors import IN_USE

router = APIRouter(prefix="/products", tags=["products"])


@router.get("/{product_id}", response_model=ProductResponse)
def get_product(product_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific product by ID."""
    return product_crud.get_product(session, user_id, product_id)


@router.get("", response_model=list[ProductResponse])
def get_products(query: Annotated[NameSearchQuery, Query()], user_id: UserIdDep, session: SessionDep):
    """List the current user's products by name, or search them by name or barcode with `q`, to autocomplete one."""
    return product_crud.get_products(session, user_id, query)


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
def create_product(product: ProductCreate, user_id: UserIdDep, session: SessionDep):
    """Create a new product."""
    db_item = product_crud.create_product(session, user_id, product)
    return commit_and_refresh(session, db_item)


@router.patch("/{product_id}", response_model=ProductResponse)
def update_product(
    product_id: int,
    product_update: ProductUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a product."""
    db_item = product_crud.update_product(session, user_id, product_id, product_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT, responses=IN_USE)
def delete_product(product_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete a product."""
    product_crud.delete_product(session, user_id, product_id)
    commit(session)

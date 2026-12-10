from fastapi import APIRouter, status

from ...crud import product_categories as product_category_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.product_category import ProductCategoryCreate, ProductCategoryResponse, ProductCategoryUpdate
from ...utils import commit, commit_and_refresh
from .errors import IN_USE

router = APIRouter(prefix="/product-categories", tags=["product categories"])


@router.get("/{category_id}", response_model=ProductCategoryResponse)
def get_product_category(category_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific product category by ID."""
    return product_category_crud.get_product_category(session, user_id, category_id)


@router.get("", response_model=list[ProductCategoryResponse])
def get_product_categories(user_id: UserIdDep, session: SessionDep):
    """Get all product categories for the current user."""
    return product_category_crud.get_product_categories(session, user_id)


@router.post("", response_model=ProductCategoryResponse, status_code=status.HTTP_201_CREATED)
def create_product_category(
    category: ProductCategoryCreate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Create a new product category."""
    db_item = product_category_crud.create_product_category(session, user_id, category)
    return commit_and_refresh(session, db_item)


@router.patch("/{category_id}", response_model=ProductCategoryResponse)
def update_product_category(
    category_id: int,
    category_update: ProductCategoryUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a product category."""
    db_item = product_category_crud.update_product_category(session, user_id, category_id, category_update)
    return commit_and_refresh(session, db_item)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT, responses=IN_USE)
def delete_product_category(category_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete a product category."""
    product_category_crud.delete_product_category(session, user_id, category_id)
    commit(session)

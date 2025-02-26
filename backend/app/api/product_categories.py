from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from ..database import get_session
from ..dependencies import get_valid_user_id
from ..schemas import ProductCategoryCreate, ProductCategoryResponse, ProductCategoryUpdate
from ..crud import product_category as product_category_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/product-categories",
    tags=["product categories"]
)


@router.get("/{category_id}", response_model=ProductCategoryResponse)
async def get_product_category(
        category_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific product category by ID."""
    return product_category_crud.get_product_category(session, user_id, category_id)


@router.get("/", response_model=list[ProductCategoryResponse])
async def get_product_categories(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all product categories for the current user."""
    return product_category_crud.get_product_categories(session, user_id)


@router.post("/", response_model=ProductCategoryResponse, status_code=status.HTTP_201_CREATED)
async def create_product_category(
        category: ProductCategoryCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new product category."""
    with transactional_session(session, error_message="Failed to create Product Category."):
        db_item = product_category_crud.create_product_category(session, user_id, category)
    session.refresh(db_item)
    return db_item


@router.patch("/{category_id}", response_model=ProductCategoryResponse)
async def update_product_category(
        category_id: int,
        category_update: ProductCategoryUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update a product category."""
    with transactional_session(session, error_message="Failed to update Product Category."):
        db_item = product_category_crud.update_product_category(
            session,
            user_id,
            category_id,
            category_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product_category(
        category_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete a product category."""
    with transactional_session(session, error_message="Failed to delete Product Category."):
        product_category_crud.delete_product_category(session, user_id, category_id)

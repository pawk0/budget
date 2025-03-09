from fastapi import APIRouter, Depends, status
from sqlmodel import Session

from backend.app.database import get_session
from backend.app.dependencies import get_valid_user_id
from backend.app.schemas import ProductCategoryCreate, ProductCategoryResponse, ProductCategoryUpdate
from backend.app.crud import product_categories as product_category_crud
from backend.app.utils import transactional_session

router = APIRouter(
    prefix="/product-categories",
    tags=["product categories"]
)


@router.get("/{category_id}", response_model=ProductCategoryResponse)
def get_product_category(
        category_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific product category by ID."""
    return product_category_crud.get_product_category(session, user_id, category_id)


@router.get("/", response_model=list[ProductCategoryResponse])
def get_product_categories(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all product categories for the current user."""
    return product_category_crud.get_product_categories(session, user_id)


@router.post("/", response_model=ProductCategoryResponse, status_code=status.HTTP_201_CREATED)
def create_product_category(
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
def update_product_category(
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
def delete_product_category(
        category_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete a product category."""
    with transactional_session(session, error_message="Failed to delete Product Category."):
        product_category_crud.delete_product_category(session, user_id, category_id)

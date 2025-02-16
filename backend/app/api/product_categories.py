from typing import Annotated, List
from fastapi import APIRouter, Depends
from sqlmodel import Session
from ..database import get_session
from ..models.models import User
from ..schemas.schemas import ProductCategoryCreate, ProductCategoryResponse, ProductCategoryUpdate
from ..security import get_current_user
from ..crud import product_category as product_category_crud

router = APIRouter(
    prefix="/product-categories",
    tags=["product categories"]
)

@router.get("/", response_model=List[ProductCategoryResponse])
async def get_product_categories(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get all product categories for the current user."""
    return product_category_crud.get_product_categories(session, current_user.id)

@router.get("/{category_id}", response_model=ProductCategoryResponse)
async def get_product_category(
    category_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get a specific product category by ID."""
    return product_category_crud.get_product_category(session, current_user.id, category_id)

@router.post("/", response_model=ProductCategoryResponse)
async def create_product_category(
    category: ProductCategoryCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Create a new product category."""
    return product_category_crud.create_product_category(session, current_user.id, category)

@router.patch("/{category_id}", response_model=ProductCategoryResponse)
async def update_product_category(
    category_id: int,
    category_update: ProductCategoryUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Update a product category."""
    return product_category_crud.update_product_category(
        session,
        current_user.id,
        category_id,
        category_update
    )

@router.delete("/{category_id}")
async def delete_product_category(
    category_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Delete a product category."""
    product_category_crud.delete_product_category(session, current_user.id, category_id)
    return {"status": "success"} 
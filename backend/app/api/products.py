from fastapi import APIRouter, Depends, status
from sqlmodel import Session
from ..database import get_session
from ..dependencies import get_valid_user_id
from ..schemas import ProductCreate, ProductResponse, ProductUpdate
from ..crud import product as product_crud
from ..utils import transactional_session

router = APIRouter(
    prefix="/products",
    tags=["products"]
)


@router.get("/{product_id}", response_model=ProductResponse)
async def get_product(
        product_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get a specific product by ID."""
    return product_crud.get_product(session, user_id, product_id)


@router.get("/", response_model=list[ProductResponse])
async def get_products(
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Get all products for the current user."""
    return product_crud.get_products(session, user_id)


@router.post("/", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
async def create_product(
        product: ProductCreate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Create a new product."""
    with transactional_session(session, error_message="Failed to create Product"):
        db_item = product_crud.create_product(session, user_id, product)
    session.refresh(db_item)
    return db_item


@router.patch("/{product_id}", response_model=ProductResponse)
async def update_product(
        product_id: int,
        product_update: ProductUpdate,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Update a product."""
    with transactional_session(session, error_message="Failed to update Product"):
        db_item = product_crud.update_product(
            session,
            user_id,
            product_id,
            product_update
        )
    session.refresh(db_item)
    return db_item


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(
        product_id: int,
        user_id: int = Depends(get_valid_user_id),
        session: Session = Depends(get_session)
):
    """Delete a product."""
    with transactional_session(session, error_message="Failed to delete Product"):
        product_crud.delete_product(session, user_id, product_id)

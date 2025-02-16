from typing import Annotated, List
from fastapi import APIRouter, Depends
from sqlmodel import Session
from ..database import get_session
from ..models.models import User
from ..schemas.schemas import ProductCreate, ProductResponse, ProductUpdate
from ..security import get_current_user
from ..crud import product as product_crud

router = APIRouter(
    prefix="/products",
    tags=["products"]
)

@router.get("/", response_model=List[ProductResponse])
async def get_products(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get all products for the current user."""
    return product_crud.get_products(session, current_user.id)

@router.get("/{product_id}", response_model=ProductResponse)
async def get_product(
    product_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Get a specific product by ID."""
    return product_crud.get_product(session, current_user.id, product_id)

@router.post("/", response_model=ProductResponse)
async def create_product(
    product: ProductCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Create a new product."""
    return product_crud.create_product(session, current_user.id, product)

@router.patch("/{product_id}", response_model=ProductResponse)
async def update_product(
    product_id: int,
    product_update: ProductUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Update a product."""
    return product_crud.update_product(
        session,
        current_user.id,
        product_id,
        product_update
    )

@router.delete("/{product_id}")
async def delete_product(
    product_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Session = Depends(get_session)
):
    """Delete a product."""
    product_crud.delete_product(session, current_user.id, product_id)
    return {"status": "success"} 
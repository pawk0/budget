from decimal import Decimal
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from .base import BaseSchema

# Product Category Schemas
class ProductCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]

class ProductCategoryCreate(ProductCategoryBase):
    pass

class ProductCategoryResponse(ProductCategoryBase):
    id: int
    user_id: int

class ProductCategoryUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None

# Product Schemas
class ProductBase(BaseSchema):
    name: Annotated[str, Field(
        min_length=3,
        max_length=50,
        description="Product name (can be same for different package sizes)"
    )]
    barcode: Annotated[str, Field(
        min_length=3,
        max_length=50,
        description="Product barcode (can be same for different package sizes)"
    )]
    product_category_id: Annotated[int, Field(
        description="Reference to product category"
    )]
    package_size: Annotated[Decimal, Field(
        max_digits=10,
        decimal_places=4,
        gt=0,
        description="Size of a single unit (e.g., 1.5 for 1.5L milk)"
    )] = Decimal("1.0")
    unit: Annotated[str, Field(
        max_length=10,
        description="Unit of measurement (e.g., L, kg, pcs)"
    )]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Milk",
                "barcode": "5901234123457",
                "product_category_id": 1,
                "package_size": 1.5,
                "unit": "L"
            }
        }
    )

class ProductCreate(ProductBase):
    pass

class ProductResponse(ProductBase):
    id: int
    user_id: int

class ProductUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(
        min_length=3,
        max_length=50,
        description="Product name (can be same for different package sizes)"
    )] = None
    barcode: Annotated[Optional[str], Field(
        min_length=3,
        max_length=50,
        description="Product barcode (can be same for different package sizes)"
    )] = None
    product_category_id: Optional[int] = None
    package_size: Annotated[Optional[Decimal], Field(
        max_digits=10,
        decimal_places=4,
        gt=0,
        description="Size of a single unit (e.g., 1.5 for 1.5L milk)"
    )] = None
    unit: Annotated[Optional[str], Field(
        max_length=10,
        description="Unit of measurement (e.g., L, kg, pcs)"
    )] = None 
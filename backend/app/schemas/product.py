from decimal import Decimal
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema


# Product Category Schemas
class ProductCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]


class ProductCategoryCreate(ProductCategoryBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Dairy Products"
            }
        }
    )


class ProductCategoryResponse(ProductCategoryBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Dairy Products"
            }
        }
    )


class ProductCategoryUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Dairy and Eggs"
            }
        }
    )


# Product Schemas
class ProductBase(BaseSchema):
    name: Annotated[str, Field(
        min_length=3,
        max_length=100,
    )]
    barcode: Annotated[Optional[str], Field(
        min_length=3,
        max_length=50,
    )]
    product_category_id: int
    package_size: Annotated[Decimal, Field(
        max_digits=10,
        decimal_places=4,
        gt=0,
    )] = Decimal("1.0")
    unit: Annotated[str, Field(
        max_length=10,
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
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Milk 3.2% Fat",
                "barcode": "5901234123457",
                "product_category_id": 1,
                "package_size": "1.5",
                "unit": "L"
            }
        }
    )


class ProductResponse(ProductBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Milk 3.2% Fat",
                "barcode": "5901234123457",
                "product_category_id": 1,
                "package_size": "1.5",
                "unit": "L"
            }
        }
    )


class ProductUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(
        min_length=3,
        max_length=100,
    )] = None
    barcode: Annotated[Optional[str], Field(
        min_length=3,
        max_length=50,
    )] = None
    product_category_id: Optional[int] = None
    package_size: Annotated[Optional[Decimal], Field(
        max_digits=10,
        decimal_places=4,
        gt=0,
    )] = None
    unit: Annotated[Optional[str], Field(
        max_length=10,
    )] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Milk 3.2% Fat UHT",
                "package_size": "2.0"
            }
        }
    )

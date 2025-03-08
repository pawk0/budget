from typing import Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema, BaseUpdateSchema, OptionalNotNull


class ProductCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: Annotated[str, Field(max_length=1000)] = ""


class ProductCategoryCreate(ProductCategoryBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Dairy Products",
                "note": "Milk, etc.",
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
                "name": "Dairy Products",
                "note": "Milk, etc.",
            }
        }
    )


class ProductCategoryUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=30)]
    note: Annotated[OptionalNotNull[str], Field(max_length=1000)]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Dairy and Eggs",
                "note": "Milk, etc.",
            }
        }
    )

from typing import Annotated

from pydantic import ConfigDict, Field

from .base import NOTE_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull


class ProductCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: NOTE_FIELD = ""


class ProductCategoryCreate(ProductCategoryBase):
    parent_id: int | None = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Dairy Products",
                "note": "Milk, etc.",
                "parent_id": None,
            }
        }
    )


class ProductCategoryResponse(ProductCategoryBase):
    id: int
    user_id: int
    parent_id: int | None = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Dairy Products",
                "note": "Milk, etc.",
                "parent_id": None,
            }
        }
    )


class ProductCategoryUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=30)] = None
    note: OptionalNotNull[NOTE_FIELD] = None
    parent_id: int | None = Field(default=None)

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Dairy and Eggs",
                "note": "Milk, etc.",
                "parent_id": 1,
            }
        }
    )

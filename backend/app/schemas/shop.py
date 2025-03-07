from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema, BaseUpdateSchema, OptionalNotNull


class ShopBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=50)]
    note: Annotated[str, Field(max_length=1000)] = ""


class ShopCreate(ShopBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Walmart Supermarket",
                "note": "New Shop",
            }
        }
    )


class ShopResponse(ShopBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Walmart Supermarket",
                "note": "New Shop",
            }
        }
    )


class ShopUpdate(BaseUpdateSchema):
    # Optional to include in PATCH, but can't be null if provided
    name: Annotated[
        OptionalNotNull[str],
        Field(min_length=3, max_length=50)
    ]

    note: Annotated[
        OptionalNotNull[str],
        Field(max_length=1000)
    ]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Walmart Hypermarket",
                "note": "New Shop",
            }
        }
    )

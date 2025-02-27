from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from .base import BaseSchema


class ShopBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]


class ShopCreate(ShopBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Walmart Supermarket"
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
                "name": "Walmart Supermarket"
            }
        }
    )


class ShopUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Walmart Hypermarket"
            }
        }
    )

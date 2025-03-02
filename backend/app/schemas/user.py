from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema


class UserBase(BaseSchema):
    login: Annotated[str, Field(min_length=3, max_length=50)]  # TODO: regex


class UserCreate(UserBase):
    password: Annotated[str, Field(min_length=5, max_length=255)]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "login": "johndoe",
                "password": "secretpassword123"
            }
        }
    )


class UserResponse(UserBase):
    id: int
    base_currency_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "login": "johndoe",
                "base_currency_id": 1,
            }
        }
    )


class UserUpdate(BaseSchema):
    login: Annotated[Optional[str], Field(min_length=3, max_length=50)] = None
    password: Annotated[Optional[str], Field(min_length=5, max_length=255)] = None
    base_currency_id: Optional[int] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "login": "johndoe_new",
                "password": "newpassword123",
                "base_currency_id": 2
            }
        }
    )

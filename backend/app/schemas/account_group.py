from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema


class AccountGroupBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: Annotated[str, Field(max_length=1000)] = ""


class AccountGroupCreate(AccountGroupBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Personal Accounts",
                "note": "My personal bank accounts"
            }
        }
    )


class AccountGroupResponse(AccountGroupBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Personal Accounts",
                "note": "My personal bank accounts"
            }
        }
    )


class AccountGroupUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None
    note: Annotated[Optional[str], Field(max_length=1000)] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Personal Banking",
                "note": "Updated note for personal accounts"
            }
        }
    )

from typing import Annotated

from pydantic import ConfigDict, Field

from .base import NOTE_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull


class AccountGroupBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: NOTE_FIELD = ""


class AccountGroupCreate(AccountGroupBase):
    model_config = ConfigDict(
        json_schema_extra={"example": {"name": "Personal Accounts", "note": "My personal bank accounts"}}
    )


class AccountGroupResponse(AccountGroupBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {"id": 1, "user_id": 1, "name": "Personal Accounts", "note": "My personal bank accounts"}
        }
    )


class AccountGroupUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=30)] = None
    note: OptionalNotNull[NOTE_FIELD] = None

    model_config = ConfigDict(
        json_schema_extra={"example": {"name": "Personal Banking", "note": "Updated note for personal accounts"}}
    )

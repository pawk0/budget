from typing import Annotated

from pydantic import ConfigDict, Field

from . import BaseSchema, BaseUpdateSchema, OptionalNotNull


class IncomeCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: Annotated[str, Field(max_length=1000)] = ""


class IncomeCategoryCreate(IncomeCategoryBase):
    parent_id: int | None = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Salary",
                "note": "Monthly salary",
                "parent_id": None,
            }
        }
    )


class IncomeCategoryResponse(IncomeCategoryBase):
    id: int
    user_id: int
    parent_id: int | None = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Salary",
                "note": "Monthly salary",
                "parent_id": None,
            }
        }
    )


class IncomeCategoryUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=30)]
    note: Annotated[OptionalNotNull[str], Field(max_length=1000)]
    parent_id: int | None = Field(default=None)

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Regular Salary",
                "note": "Weekly salary",
                "parent_id": 1,
            }
        }
    )

from typing import Annotated

from pydantic import ConfigDict, Field

from .base import NOTE_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull


# Tag Schemas
class TagBase(BaseSchema):
    name: Annotated[str, Field(min_length=1, max_length=30)]
    note: NOTE_FIELD = ""


class TagCreate(TagBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Groceries",
                "note": "Groceries for John",
            }
        }
    )


class TagResponse(TagBase):
    id: int
    user_id: int

    income_ids: list[int] = Field(default_factory=list)
    expense_ids: list[int] = Field(default_factory=list)
    transfer_ids: list[int] = Field(default_factory=list)

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Groceries",
                "note": "Groceries for John",
                "income_ids": [1, 2, 3],
                "expense_ids": [3],
                "transfer_ids": [],
            }
        }
    )


class TagUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=1, max_length=30)] = None
    note: OptionalNotNull[NOTE_FIELD] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Food & Groceries",
                "note": "Groceries for Zoe",
            }
        }
    )


class IncomeTagResponse(BaseSchema):
    """Response for successful tag association with income"""

    income_id: int
    tag_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "income_id": 123,
                "tag_id": 456,
            }
        }
    )


class ExpenseTagResponse(BaseSchema):
    """Response for successful tag association with expense"""

    expense_id: int
    tag_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "expense_id": 123,
                "tag_id": 456,
            }
        }
    )


class TransferTagResponse(BaseSchema):
    """Response for successful tag association with transfer"""

    transfer_id: int
    tag_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "transfer_id": 123,
                "tag_id": 456,
            }
        }
    )

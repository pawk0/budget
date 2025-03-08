from datetime import datetime
from typing import Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema, BaseUpdateSchema, OptionalNotNull


# Tag Schemas
class TagBase(BaseSchema):
    name: Annotated[str, Field(min_length=1, max_length=30)]
    note: Annotated[str, Field(max_length=1000)] = ""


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

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Groceries",
                "note": "Groceries for John",
            }
        }
    )


class TagUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=1, max_length=30)]
    note: Annotated[OptionalNotNull[str], Field(max_length=1000)]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Food & Groceries",
                "note": "Groceries for Zoe",
            }
        }
    )


# TODO: Consider if tag assoc update is needed.
# Tag Association Base
class TagAssociationBase(BaseSchema):
    tag_id: int


# Income Tag Associations
class IncomeTagCreate(TagAssociationBase):
    income_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "income_id": 1,
                "tag_id": 1
            }
        }
    )


class IncomeTagResponse(IncomeTagCreate):
    id: int
    income_id: int
    user_id: int
    tagged_at: datetime

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "income_id": 1,
                "tag_id": 1,
                "tagged_at": "2024-02-16T10:00:00Z"
            }
        }
    )


# Transfer Tag Associations
class TransferTagCreate(TagAssociationBase):
    transfer_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "transfer_id": 1,
                "tag_id": 1
            }
        }
    )


class TransferTagResponse(TransferTagCreate):
    id: int
    transfer_id: int
    user_id: int
    tagged_at: datetime

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "transfer_id": 1,
                "tag_id": 1,
                "tagged_at": "2024-02-16T10:00:00Z"
            }
        }
    )


# Expense Tag Associations
class ExpenseTagCreate(TagAssociationBase):
    expense_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "expense_id": 1,
                "tag_id": 1
            }
        }
    )


class ExpenseTagResponse(ExpenseTagCreate):
    id: int
    expense_id: int
    user_id: int
    tagged_at: datetime

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "expense_id": 1,
                "tag_id": 1,
                "tagged_at": "2024-02-16T10:00:00Z"
            }
        }
    )

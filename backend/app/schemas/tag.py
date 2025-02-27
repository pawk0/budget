from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema
from . import IncomeResponse
from . import TransferResponse
from . import ExpenseResponse


# Tag Schemas
class TagBase(BaseSchema):
    name: Annotated[str, Field(min_length=1, max_length=30)]


class TagCreate(TagBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Groceries"
            }
        }
    )


class TagResponse(TagBase):
    id: int
    user_id: int
    created_at: datetime

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Groceries",
                "created_at": "2024-02-16T10:00:00Z"
            }
        }
    )


class TagUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=1, max_length=30)] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Food & Groceries"
            }
        }
    )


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


# Bulk Tag Operations
class BulkTagCreate(BaseSchema):
    tag_ids: list[int] = Field(description="List of tag IDs to associate")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "tag_ids": [1, 2, 3]
            }
        }
    )


class BulkIncomeTagCreate(BulkTagCreate):
    income_id: int = Field(description="Income to associate tags with")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "income_id": 1,
                "tag_ids": [1, 2, 3]
            }
        }
    )


class BulkTransferTagCreate(BulkTagCreate):
    transfer_id: int = Field(description="Transfer to associate tags with")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "transfer_id": 1,
                "tag_ids": [1, 2, 3]
            }
        }
    )


class BulkExpenseTagCreate(BulkTagCreate):
    expense_id: int = Field(description="Expense to associate tags with")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "expense_id": 1,
                "tag_ids": [1, 2, 3]
            }
        }
    )


class TaggedTransactions(BaseSchema):
    incomes: list[IncomeResponse] = Field(default_factory=list)
    transfers: list[TransferResponse] = Field(default_factory=list)
    expenses: list[ExpenseResponse] = Field(default_factory=list)

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "incomes": [
                    {
                        "id": 1,
                        "user_id": 1,
                        "bank_account_id": 1,
                        "income_category_id": 1,
                        "transaction_currency_id": 1,
                        "amount_in_transaction_currency": "5000.00",
                        "amount_in_user_currency": "5000.00",
                        "amount_in_bank_account_currency": "5000.00",
                        "income_date": "2024-02-16T10:00:00Z",
                        "note": "Monthly salary"
                    }
                ],
                "transfers": [
                    {
                        "id": 1,
                        "user_id": 1,
                        "from_account_id": 1,
                        "to_account_id": 2,
                        "amount_in_source_currency": "1000.00",
                        "amount_in_destination_currency": "230.00",
                        "amount_in_user_currency": "1000.00",
                        "transfer_date": "2024-02-16T10:00:00Z",
                        "note": "Transfer to EUR account"
                    }
                ],
                "expenses": [
                    {
                        "id": 1,
                        "user_id": 1,
                        "shop_id": 1,
                        "transaction_currency_id": 1,
                        "amount_in_transaction_currency": "156.78",
                        "amount_in_user_currency": "156.78",
                        "expense_date": "2024-02-16T10:00:00Z",
                        "note": "Weekly grocery shopping"
                    }
                ]
            }
        }
    )

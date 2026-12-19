from typing import Annotated

from pydantic import ConfigDict, Field

from .base import (
    MONETARY_FIELD,
    NOTE_FIELD,
    TAG_IDS_FIELD,
    UTC_DATETIME_FIELD,
    BaseSchema,
    BaseUpdateSchema,
    OptionalNotNull,
)
from .page import Page, TransactionListQuery


class IncomeBase(BaseSchema):
    bank_account_id: int
    income_category_id: int
    transaction_currency_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_bank_account_currency: MONETARY_FIELD
    income_date: UTC_DATETIME_FIELD
    note: NOTE_FIELD = ""


class IncomeCreate(IncomeBase):
    """A new income with any of its tags, which are stored with it or not at all."""

    tag_ids: TAG_IDS_FIELD = Field(default_factory=list)

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_id": 1,
                "income_category_id": 1,
                "transaction_currency_id": 1,
                "amount_in_transaction_currency": "5000.00",
                "amount_in_bank_account_currency": "5000.00",
                "income_date": "2024-02-16T10:00:00Z",
                "note": "Monthly salary for February",
                "tag_ids": [1],
            }
        }
    )


class IncomeResponse(IncomeBase):
    id: int
    user_id: int
    amount_in_user_currency: MONETARY_FIELD
    tag_ids: list[int]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "bank_account_id": 1,
                "income_category_id": 1,
                "transaction_currency_id": 1,
                "amount_in_transaction_currency": "5000.00",
                "amount_in_user_currency": "5000.00",
                "amount_in_bank_account_currency": "5000.00",
                "income_date": "2024-02-16T10:00:00Z",
                "note": "Monthly salary for February",
                "tag_ids": [1, 2, 3],
            }
        }
    )


class IncomeUpdate(BaseUpdateSchema):
    """Changes to an income. `tag_ids`, if sent, replaces its tags as a whole."""

    bank_account_id: OptionalNotNull[int] = None
    income_category_id: OptionalNotNull[int] = None
    transaction_currency_id: OptionalNotNull[int] = None
    amount_in_transaction_currency: OptionalNotNull[MONETARY_FIELD] = None
    amount_in_bank_account_currency: OptionalNotNull[MONETARY_FIELD] = None
    income_date: OptionalNotNull[UTC_DATETIME_FIELD] = None
    note: OptionalNotNull[NOTE_FIELD] = None
    tag_ids: OptionalNotNull[TAG_IDS_FIELD] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_in_transaction_currency": "5500.00",
                "amount_in_user_currency": "5500.00",
                "amount_in_bank_account_currency": "5500.00",
                "note": "Updated salary amount for February",
                "tag_ids": [1, 2],
            }
        }
    )


class IncomeListQuery(TransactionListQuery):
    bank_account_id: Annotated[int | None, Field(description="Only incomes credited to this account")] = None
    income_category_id: Annotated[
        int | None, Field(description="Only incomes in this income category or one of its subcategories")
    ] = None


class IncomePage(Page[IncomeResponse]):
    pass

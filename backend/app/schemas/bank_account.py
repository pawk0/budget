from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema, BaseUpdateSchema, OptionalNotNull, MONETARY_FIELD


class BankAccountBase(BaseSchema):
    bank_account_group_id: int
    currency_id: int
    name: Annotated[str, Field(min_length=3, max_length=50)]
    note: Annotated[str, Field(max_length=1000)] = ""
    is_included_in_total: bool = True
    is_visible: bool = True


class BankAccountCreate(BankAccountBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_group_id": 1,
                "currency_id": 1,
                "name": "Savings Account",
                "note": "Main savings account",
                "is_included_in_total": True,
                "is_visible": True
            }
        }
    )


class BankAccountResponse(BankAccountBase):
    id: int
    user_id: int
    created_at: datetime
    balance: MONETARY_FIELD
    balance_in_user_currency: MONETARY_FIELD

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "bank_account_group_id": 1,
                "currency_id": 1,
                "name": "Savings Account",
                "note": "Main savings account",
                "is_included_in_total": True,
                "is_visible": True,
                "created_at": "2024-02-16T10:00:00Z",
                "balance": "50.15",
                "balance_in_user_currency": "50.15",
            }
        }
    )


class BankAccountUpdate(BaseUpdateSchema):
    bank_account_group_id: OptionalNotNull[int]
    currency_id: OptionalNotNull[int]
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=50)]
    note: Annotated[OptionalNotNull[str], Field(max_length=1000)]

    is_included_in_total: OptionalNotNull[bool]
    is_visible: OptionalNotNull[bool]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Premium Savings Account",
                "note": "Upgraded savings account with better interest rate",
                "is_included_in_total": True
            }
        }
    )

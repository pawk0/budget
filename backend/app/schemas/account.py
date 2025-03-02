from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema


# Account Group Schemas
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


# Bank Account Schemas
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
            }
        }
    )


class BankAccountUpdate(BaseSchema):
    bank_account_group_id: Optional[int] = None
    currency_id: Optional[int] = None
    name: Annotated[Optional[str], Field(min_length=3, max_length=50)] = None
    note: Annotated[Optional[str], Field(max_length=1000)] = None

    is_included_in_total: Optional[bool] = None
    is_visible: Optional[bool] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Premium Savings Account",
                "note": "Upgraded savings account with better interest rate",
                "is_included_in_total": True
            }
        }
    )

from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from .base import BaseSchema

# Account Group Schemas
class AccountGroupBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: Optional[str] = None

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
    note: Optional[str] = None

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
    account_group_id: int
    currency_id: int
    name: Annotated[str, Field(min_length=3, max_length=50)]
    note: Optional[str] = None
    include_in_total: bool = True
    is_visible: bool = True

class BankAccountCreate(BankAccountBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "account_group_id": 1,
                "currency_id": 1,
                "name": "Savings Account",
                "note": "Main savings account",
                "include_in_total": True,
                "is_visible": True
            }
        }
    )

class BankAccountResponse(BankAccountBase):
    id: int
    user_id: int
    created_at: datetime
    closed_at: Optional[datetime] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "account_group_id": 1,
                "currency_id": 1,
                "name": "Savings Account",
                "note": "Main savings account",
                "include_in_total": True,
                "is_visible": True,
                "created_at": "2024-02-16T10:00:00Z",
                "closed_at": None
            }
        }
    )

class BankAccountUpdate(BaseSchema):
    account_group_id: Optional[int] = None
    currency_id: Optional[int] = None
    name: Annotated[Optional[str], Field(min_length=3, max_length=50)] = None
    note: Optional[str] = None
    include_in_total: Optional[bool] = None
    is_visible: Optional[bool] = None
    closed_at: Optional[datetime] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Premium Savings Account",
                "note": "Upgraded savings account with better interest rate",
                "include_in_total": True
            }
        }
    ) 
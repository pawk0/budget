from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field

from .base import BaseSchema

# Account Group Schemas
class AccountGroupBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: Optional[str] = None

class AccountGroupCreate(AccountGroupBase):
    pass

class AccountGroupResponse(AccountGroupBase):
    id: int
    user_id: int

class AccountGroupUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None
    note: Optional[str] = None

# Bank Account Schemas
class BankAccountBase(BaseSchema):
    account_group_id: int
    currency_id: int
    name: Annotated[str, Field(min_length=3, max_length=50)]
    note: Optional[str] = None
    include_in_total: bool = True
    is_visible: bool = True

class BankAccountCreate(BankAccountBase):
    pass

class BankAccountResponse(BankAccountBase):
    id: int
    user_id: int
    created_at: datetime
    closed_at: Optional[datetime] = None

class BankAccountUpdate(BaseSchema):
    account_group_id: Optional[int] = None
    currency_id: Optional[int] = None
    name: Annotated[Optional[str], Field(min_length=3, max_length=50)] = None
    note: Optional[str] = None
    include_in_total: Optional[bool] = None
    is_visible: Optional[bool] = None
    closed_at: Optional[datetime] = None 
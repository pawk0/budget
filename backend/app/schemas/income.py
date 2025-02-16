from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field

from .base import BaseSchema
from .common import MONETARY_FIELD, OPTIONAL_MONETARY_FIELD

# Income Category Schemas
class IncomeCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]

class IncomeCategoryCreate(IncomeCategoryBase):
    pass

class IncomeCategoryResponse(IncomeCategoryBase):
    id: int
    user_id: int

class IncomeCategoryUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None

# Income Schemas
class IncomeBase(BaseSchema):
    bank_account_id: int
    income_category_id: int
    transaction_currency_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_user_currency: MONETARY_FIELD
    amount_in_bank_account_currency: MONETARY_FIELD
    income_date: datetime
    note: Optional[str] = None

class IncomeCreate(IncomeBase):
    pass

class IncomeResponse(IncomeBase):
    id: int
    user_id: int

class IncomeUpdate(BaseSchema):
    bank_account_id: Optional[int] = None
    income_category_id: Optional[int] = None
    transaction_currency_id: Optional[int] = None
    amount_in_transaction_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_user_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_bank_account_currency: OPTIONAL_MONETARY_FIELD = None
    income_date: Optional[datetime] = None
    note: Optional[str] = None 
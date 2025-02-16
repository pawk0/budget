from datetime import datetime
from decimal import Decimal
from typing import Optional, Annotated
from pydantic import Field

from .base import BaseSchema
from .common import MONETARY_FIELD, OPTIONAL_MONETARY_FIELD

# Expense Schemas
class ExpenseBase(BaseSchema):
    shop_id: int
    transaction_currency_id: int
    total_amount: MONETARY_FIELD
    amount_in_user_currency: MONETARY_FIELD
    expense_date: datetime
    note: Optional[str] = None

class ExpenseCreate(ExpenseBase):
    pass

class ExpenseResponse(ExpenseBase):
    id: int
    user_id: int

class ExpenseUpdate(BaseSchema):
    shop_id: Optional[int] = None
    transaction_currency_id: Optional[int] = None
    total_amount: OPTIONAL_MONETARY_FIELD = None
    amount_in_user_currency: OPTIONAL_MONETARY_FIELD = None
    expense_date: Optional[datetime] = None
    note: Optional[str] = None

# Expense Payment Split Schemas
class ExpensePaymentSplitBase(BaseSchema):
    expense_id: int
    bank_account_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_account_currency: MONETARY_FIELD
    amount_in_user_currency: MONETARY_FIELD

class ExpensePaymentSplitCreate(ExpensePaymentSplitBase):
    pass

class ExpensePaymentSplitResponse(ExpensePaymentSplitBase):
    id: int
    user_id: int

class ExpensePaymentSplitUpdate(BaseSchema):
    amount_in_transaction_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_account_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_user_currency: OPTIONAL_MONETARY_FIELD = None

# Expense Item Schemas
class ExpenseItemBase(BaseSchema):
    expense_id: int
    product_id: int
    quantity: Annotated[Decimal, Field(max_digits=10, decimal_places=4)]
    unit_price: MONETARY_FIELD
    total_price: MONETARY_FIELD

class ExpenseItemCreate(ExpenseItemBase):
    pass

class ExpenseItemResponse(ExpenseItemBase):
    id: int
    user_id: int

class ExpenseItemUpdate(BaseSchema):
    product_id: Optional[int] = None
    quantity: Annotated[Optional[Decimal], Field(max_digits=10, decimal_places=4)] = None
    unit_price: OPTIONAL_MONETARY_FIELD = None
    total_price: OPTIONAL_MONETARY_FIELD = None 
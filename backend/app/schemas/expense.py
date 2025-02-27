from datetime import datetime
from decimal import Decimal
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema, MONETARY_FIELD, OPTIONAL_MONETARY_FIELD


# Expense Schemas
class ExpenseBase(BaseSchema):
    shop_id: int
    transaction_currency_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_user_currency: MONETARY_FIELD
    expense_date: datetime
    note: Optional[str] = None


class ExpenseCreate(ExpenseBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "shop_id": 1,
                "transaction_currency_id": 1,
                "amount_in_transaction_currency": "156.78",
                "amount_in_user_currency": "156.78",
                "expense_date": "2024-02-16T10:00:00Z",
                "note": "Weekly grocery shopping"
            }
        }
    )


class ExpenseResponse(ExpenseBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "shop_id": 1,
                "transaction_currency_id": 1,
                "amount_in_transaction_currency": "156.78",
                "amount_in_user_currency": "156.78",
                "expense_date": "2024-02-16T10:00:00Z",
                "note": "Weekly grocery shopping"
            }
        }
    )


class ExpenseUpdate(BaseSchema):
    shop_id: Optional[int] = None
    transaction_currency_id: Optional[int] = None
    amount_in_transaction_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_user_currency: OPTIONAL_MONETARY_FIELD = None
    expense_date: Optional[datetime] = None
    note: Optional[str] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_in_transaction_currency": "162.45",
                "amount_in_user_currency": "162.45",
                "note": "Added some items to the grocery list"
            }
        }
    )


# Expense Payment Split Schemas
class ExpensePaymentSplitBase(BaseSchema):
    expense_id: int
    bank_account_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_bank_account_currency: MONETARY_FIELD


class ExpensePaymentSplitCreate(ExpensePaymentSplitBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "expense_id": 1,
                "bank_account_id": 1,
                "amount_in_transaction_currency": "100.00",
                "amount_in_bank_account_currency": "100.00",
            }
        }
    )


class ExpensePaymentSplitResponse(ExpensePaymentSplitBase):
    id: int
    user_id: int
    amount_in_user_currency: MONETARY_FIELD

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "expense_id": 1,
                "bank_account_id": 1,
                "amount_in_transaction_currency": "100.00",
                "amount_in_bank_account_currency": "100.00",
                "amount_in_user_currency": "100.00"
            }
        }
    )


class ExpensePaymentSplitUpdate(BaseSchema):
    amount_in_transaction_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_bank_account_currency: OPTIONAL_MONETARY_FIELD = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_in_transaction_currency": "120.00",
                "amount_in_bank_account_currency": "120.00",
            }
        }
    )


# Expense Item Schemas
class ExpenseItemBase(BaseSchema):
    expense_id: int
    product_id: int
    quantity: Annotated[Decimal, Field(max_digits=10, decimal_places=4)]
    unit_price: MONETARY_FIELD
    total_price: MONETARY_FIELD


class ExpenseItemCreate(ExpenseItemBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "expense_id": 1,
                "product_id": 1,
                "quantity": "2.000",
                "unit_price": "3.99",
                "total_price": "7.98"
            }
        }
    )


class ExpenseItemResponse(ExpenseItemBase):
    id: int
    user_id: int
    unit_price_in_user_currency: MONETARY_FIELD
    total_price_in_user_currency: MONETARY_FIELD

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "expense_id": 1,
                "product_id": 1,
                "quantity": "2.000",
                "unit_price": "3.99",
                "total_price": "7.98",
                "unit_price_in_user_currency": "3.99",
                "total_price_in_user_currency": "7.98"
            }
        }
    )


class ExpenseItemUpdate(BaseSchema):
    product_id: Optional[int] = None
    quantity: Annotated[Optional[Decimal], Field(max_digits=10, decimal_places=4)] = None
    unit_price: OPTIONAL_MONETARY_FIELD = None
    total_price: OPTIONAL_MONETARY_FIELD = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "quantity": "3.000",
                "unit_price": "3.99",
                "total_price": "11.97"
            }
        }
    )

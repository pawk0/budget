from decimal import Decimal
from typing import Annotated

from pydantic import AwareDatetime, BeforeValidator, ConfigDict, Field

from . import MONETARY_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull, datetime_utc_validator


# Expense Schemas
class ExpenseBase(BaseSchema):
    shop_id: int
    transaction_currency_id: int
    liability_id: int | None = None
    expense_date: Annotated[AwareDatetime, BeforeValidator(datetime_utc_validator)]
    note: Annotated[str, Field(max_length=1000)] = ""


class ExpenseCreate(ExpenseBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "shop_id": 1,
                "transaction_currency_id": 1,
                "expense_date": "2024-02-16T10:00:00Z",
                "note": "Weekly grocery shopping"
            }
        }
    )


class ExpenseResponse(ExpenseBase):
    id: int
    user_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_user_currency: MONETARY_FIELD
    tag_ids: list[int]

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
                "note": "Weekly grocery shopping",
                "tag_ids": [1, 2, 3],
            }
        }
    )


class ExpenseUpdate(BaseUpdateSchema):
    shop_id: OptionalNotNull[int]
    transaction_currency_id: OptionalNotNull[int]
    liability_id: int | None = None
    expense_date: OptionalNotNull[Annotated[AwareDatetime, BeforeValidator(datetime_utc_validator)]]
    note: Annotated[OptionalNotNull[str], Field(max_length=1000)]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "note": "Added some items to the grocery list"
            }
        }
    )


# Expense Payment Split Schemas
class ExpensePaymentSplitBase(BaseSchema):
    bank_account_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_bank_account_currency: MONETARY_FIELD


class ExpensePaymentSplitCreate(ExpensePaymentSplitBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_id": 1,
                "amount_in_transaction_currency": "100.00",
                "amount_in_bank_account_currency": "100.00",
            }
        }
    )


class ExpensePaymentSplitResponse(ExpensePaymentSplitBase):
    id: int
    expense_id: int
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


class ExpensePaymentSplitUpdate(BaseUpdateSchema):
    bank_account_id: OptionalNotNull[int]
    amount_in_transaction_currency: OptionalNotNull[MONETARY_FIELD]
    amount_in_bank_account_currency: OptionalNotNull[MONETARY_FIELD]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_id": 2,
                "amount_in_transaction_currency": "120.00",
                "amount_in_bank_account_currency": "120.00",
            }
        }
    )


# Expense Item Schemas
class ExpenseItemBase(BaseSchema):
    product_id: int
    quantity: Annotated[Decimal, Field(max_digits=10, decimal_places=4)]
    unit_price: MONETARY_FIELD


class ExpenseItemCreate(ExpenseItemBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "product_id": 1,
                "quantity": "2.000",
                "unit_price": "3.99"
            }
        }
    )


class ExpenseItemResponse(ExpenseItemBase):
    id: int
    user_id: int
    expense_id: int
    total_price: MONETARY_FIELD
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


class ExpenseItemUpdate(BaseUpdateSchema):
    product_id: OptionalNotNull[int]
    quantity: Annotated[OptionalNotNull[Decimal], Field(max_digits=10, decimal_places=4)]
    unit_price: OptionalNotNull[MONETARY_FIELD]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "quantity": "3.000",
                "unit_price": "3.99"
            }
        }
    )

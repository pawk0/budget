from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from . import BaseSchema, MONETARY_FIELD, OPTIONAL_MONETARY_FIELD


# Income Category Schemas
class IncomeCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: Annotated[str, Field(max_length=1000)] = ""


class IncomeCategoryCreate(IncomeCategoryBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Salary",
                "note": "Monthly salary",
            }
        }
    )


class IncomeCategoryResponse(IncomeCategoryBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Salary",
                "note": "Monthly salary",
            }
        }
    )


class IncomeCategoryUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None
    note: Annotated[Optional[str], Field(max_length=1000)] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Regular Salary",
                "note": "Weekly salary",
            }
        }
    )


# Income Schemas
class IncomeBase(BaseSchema):
    bank_account_id: int
    income_category_id: int
    transaction_currency_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_bank_account_currency: MONETARY_FIELD
    income_date: datetime
    note: Annotated[str, Field(max_length=1000)] = ""


class IncomeCreate(IncomeBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_id": 1,
                "income_category_id": 1,
                "transaction_currency_id": 1,
                "amount_in_transaction_currency": "5000.00",
                "amount_in_bank_account_currency": "5000.00",
                "income_date": "2024-02-16T10:00:00Z",
                "note": "Monthly salary for February"
            }
        }
    )


class IncomeResponse(IncomeBase):
    id: int
    user_id: int
    amount_in_user_currency: MONETARY_FIELD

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
                "note": "Monthly salary for February"
            }
        }
    )


class IncomeUpdate(BaseSchema):
    bank_account_id: Optional[int] = None
    income_category_id: Optional[int] = None
    transaction_currency_id: Optional[int] = None
    amount_in_transaction_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_bank_account_currency: OPTIONAL_MONETARY_FIELD = None
    income_date: Optional[datetime] = None
    note: Annotated[Optional[str], Field(max_length=1000)] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_in_transaction_currency": "5500.00",
                "amount_in_user_currency": "5500.00",
                "amount_in_bank_account_currency": "5500.00",
                "note": "Updated salary amount for February"
            }
        }
    )

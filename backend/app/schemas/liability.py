from typing import Annotated
from datetime import datetime
from pydantic import Field, ConfigDict, BeforeValidator, AwareDatetime

from . import (
    BaseSchema,
    OptionalNotNull,
    BaseUpdateSchema,
    MONETARY_FIELD,
    datetime_utc_validator
)


class LiabilityBase(BaseSchema):
    liability_category_id: int
    transaction_currency_id: int
    product_id: int | None = None
    name: Annotated[str, Field(min_length=3, max_length=100)]
    principal_amount: MONETARY_FIELD
    liability_date: Annotated[AwareDatetime, BeforeValidator(datetime_utc_validator)]
    note: Annotated[str, Field(max_length=1000)] = ""


class LiabilityCreate(LiabilityBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "liability_category_id": 1,
                "transaction_currency_id": 1,
                "product_id": 1,
                "name": "iPhone 15 Pro - MediaExpert HP",
                "principal_amount": "5000.00",
                "liability_date": "2024-03-15T10:00:00Z",
                "note": "0% APR over 10 months",
            }
        }
    )


class LiabilityResponse(LiabilityBase):
    id: int
    user_id: int
    total_disbursed: MONETARY_FIELD
    total_repaid: MONETARY_FIELD
    total_interest: MONETARY_FIELD
    remaining_balance: MONETARY_FIELD
    is_settled: bool

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "liability_category_id": 1,
                "transaction_currency_id": 1,
                "product_id": 1,
                "name": "iPhone 15 Pro - MediaExpert HP",
                "principal_amount": "5000.00",
                "liability_date": "2024-03-15T10:00:00Z",
                "note": "0% APR over 10 months",
                "total_disbursed": "0.00",
                "total_repaid": "500.00",
                "total_interest": "0.00",
                "remaining_balance": "4500.00",
                "is_settled": False
            }
        }
    )


class LiabilityUpdate(BaseUpdateSchema):
    liability_category_id: OptionalNotNull[int]
    transaction_currency_id: OptionalNotNull[int]
    product_id: int | None = None
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=100)]
    principal_amount: OptionalNotNull[MONETARY_FIELD]
    liability_date: Annotated[OptionalNotNull[AwareDatetime], BeforeValidator(datetime_utc_validator)]
    note: Annotated[OptionalNotNull[str], Field(max_length=1000)]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Updated iPhone 15 Pro - MediaExpert HP",
                "note": "0% APR over 12 months",
            }
        }
    )
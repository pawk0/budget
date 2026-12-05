from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import ConfigDict, Field, StringConstraints

from . import BaseSchema, BaseUpdateSchema, OptionalNotNull

ISO_CODE_CONSTRAINTS = StringConstraints(
    to_upper=True,
    min_length=3,
    max_length=3,
    pattern="^[A-Z]{3}$"
)


class CurrencyBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    iso_code: Annotated[str, ISO_CODE_CONSTRAINTS]
    exchange_rate: Annotated[Decimal, Field(max_digits=15, decimal_places=8, gt=0)] = Decimal("1.0")
    is_custom: bool = False


class CurrencyCreate(CurrencyBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Euro",
                "iso_code": "EUR",
                "exchange_rate": "4.3721",
                "is_custom": False
            }
        }
    )


class CurrencyResponse(CurrencyBase):
    id: int
    user_id: int
    updated_at: datetime

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 2,
                "user_id": 1,
                "name": "Euro",
                "iso_code": "EUR",
                "is_custom": False,
                "exchange_rate": "4.3721",
                "updated_at": "2024-02-16T10:00:00Z"
            }
        }
    )


class CurrencyUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=30)]
    iso_code: Annotated[OptionalNotNull[str], ISO_CODE_CONSTRAINTS]
    exchange_rate: Annotated[OptionalNotNull[Decimal], Field(max_digits=15, decimal_places=8, gt=0)]
    is_custom: OptionalNotNull[bool]

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "name": "British Pound Sterling",
                    "iso_code": "GBP",
                    "exchange_rate": "4.3825",
                },
                {
                    "name": "British Pound Sterling",
                    "iso_code": "GBP",  # Update currency name and ISO code
                },
                {
                    "name": "Euro",
                    "exchange_rate": "4.4721",  # Update currency name and exchange rate
                },
                {
                    "name": "Custom Token",
                    "exchange_rate": "1000",
                    "iso_code": "TOK",
                    "is_custom": True,
                }
            ]
        }
    )


class CurrencyRateUpdate(BaseSchema):
    iso_code: Annotated[str, ISO_CODE_CONSTRAINTS]
    exchange_rate: Annotated[Decimal, Field(max_digits=15, decimal_places=8, gt=0)]


class CurrencyBulkRateUpdate(BaseSchema):
    updates: list[CurrencyRateUpdate]

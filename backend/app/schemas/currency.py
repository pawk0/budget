from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import ConfigDict, Field, StringConstraints

from ..enums import RateSource
from .base import EXCHANGE_RATE_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull

# Pydantic checks the pattern before applying to_upper, so the pattern accepts either case and
# to_upper then stores the code upper-cased ("usd" -> "USD").
ISO_CODE_CONSTRAINTS = StringConstraints(to_upper=True, min_length=3, max_length=3, pattern="^[A-Za-z]{3}$")


class CurrencyBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    iso_code: Annotated[str, ISO_CODE_CONSTRAINTS]
    exchange_rate: EXCHANGE_RATE_FIELD = Decimal("1.0")
    is_custom: bool = False


class CurrencyCreate(CurrencyBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {"name": "Euro", "iso_code": "EUR", "exchange_rate": "4.3721", "is_custom": False}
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
                "updated_at": "2024-02-16T10:00:00Z",
            }
        }
    )


class CurrencyUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=30)] = None
    iso_code: Annotated[OptionalNotNull[str], ISO_CODE_CONSTRAINTS] = None
    exchange_rate: OptionalNotNull[EXCHANGE_RATE_FIELD] = None
    is_custom: OptionalNotNull[bool] = None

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
                },
            ]
        }
    )


class CurrencyRateUpdate(BaseSchema):
    iso_code: Annotated[str, ISO_CODE_CONSTRAINTS]
    exchange_rate: EXCHANGE_RATE_FIELD


class CurrencyBulkRateUpdate(BaseSchema):
    updates: list[CurrencyRateUpdate]
    rate_date: date | None = Field(
        default=None, description="Day the rates apply from (default: today). Earlier days keep their own rates."
    )


class ExchangeRateResponse(BaseSchema):
    rate_date: date
    rate: EXCHANGE_RATE_FIELD
    quote_currency_id: int
    source: RateSource

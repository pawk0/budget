from datetime import datetime
from decimal import Decimal
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from .base import BaseSchema

class CurrencyBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=20)]
    iso_code: Annotated[str, Field(min_length=3, max_length=3, pattern="^[A-Z]{3}$")]
    exchange_rate: Annotated[Decimal, Field(max_digits=15, decimal_places=8, gt=0)] = Decimal("1.0")

class CurrencyCreate(CurrencyBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Euro",
                "iso_code": "EUR",
                "exchange_rate": "4.3721"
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
                "exchange_rate": "4.3721",
                "updated_at": "2024-02-16T10:00:00Z"
            }
        }
    )

class CurrencyUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=20)] = None
    iso_code: Annotated[Optional[str], Field(min_length=3, max_length=3, pattern="^[A-Z]{3}$")] = None
    exchange_rate: Annotated[Optional[Decimal], Field(max_digits=15, decimal_places=8, gt=0)] = None

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "exchange_rate": "4.3825",  # Only updating exchange rate
                    "description": "Update just the exchange rate (most common)"
                },
                {
                    "name": "British Pound Sterling",
                    "iso_code": "GBP",  # Updating name and ISO code together
                    "description": "Update currency name and ISO code"
                },
                {
                    "name": "Euro",
                    "exchange_rate": "4.4721",  # Updating name and rate together
                    "description": "Update currency name and exchange rate"
                }
            ]
        }
    ) 
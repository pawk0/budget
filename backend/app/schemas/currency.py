from datetime import datetime
from decimal import Decimal
from typing import Optional, Annotated
from pydantic import Field

from .base import BaseSchema

class CurrencyBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=20)]
    iso_code: Annotated[str, Field(min_length=3, max_length=3, pattern="^[A-Z]{3}$")]
    exchange_rate: Annotated[Decimal, Field(max_digits=15, decimal_places=8, gt=0)] = Decimal("1.0")

class CurrencyCreate(CurrencyBase):
    pass

class CurrencyResponse(CurrencyBase):
    id: int
    user_id: int
    updated_at: datetime

class CurrencyUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=20)] = None
    iso_code: Annotated[Optional[str], Field(min_length=3, max_length=3, pattern="^[A-Z]{3}$")] = None
    exchange_rate: Annotated[Optional[Decimal], Field(max_digits=15, decimal_places=8, gt=0)] = None 
from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field, ConfigDict

from .base import BaseSchema

class CardBase(BaseSchema):
    bank_account_id: int
    name: Annotated[str, Field(min_length=3, max_length=30)]
    last_four_digits: Annotated[str, Field(min_length=4, max_length=4)]
    note: Optional[str] = None

class CardCreate(CardBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_id": 1,
                "name": "Debit Mastercard",
                "last_four_digits": "1234",
                "note": "Main debit card"
            }
        }
    )

class CardResponse(CardBase):
    id: int
    user_id: int
    created_at: datetime
    closed_at: Optional[datetime] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "bank_account_id": 1,
                "name": "Debit Mastercard",
                "last_four_digits": "1234",
                "note": "Main debit card",
                "created_at": "2024-02-16T10:00:00Z",
                "closed_at": None
            }
        }
    )

class CardUpdate(BaseSchema):
    bank_account_id: Optional[int] = None
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None
    last_four_digits: Annotated[Optional[str], Field(min_length=4, max_length=4)] = None
    note: Optional[str] = None
    closed_at: Optional[datetime] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Debit Mastercard Gold",
                "note": "Upgraded debit card with better benefits"
            }
        }
    ) 
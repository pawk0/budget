from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field

from .base import BaseSchema

class CardBase(BaseSchema):
    bank_account_id: int
    name: Annotated[str, Field(min_length=3, max_length=30)]
    last_four_digits: Annotated[str, Field(min_length=4, max_length=4)]
    note: Optional[str] = None

class CardCreate(CardBase):
    pass

class CardResponse(CardBase):
    id: int
    user_id: int
    created_at: datetime
    closed_at: Optional[datetime] = None

class CardUpdate(BaseSchema):
    bank_account_id: Optional[int] = None
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None
    last_four_digits: Annotated[Optional[str], Field(min_length=4, max_length=4)] = None
    note: Optional[str] = None
    closed_at: Optional[datetime] = None 
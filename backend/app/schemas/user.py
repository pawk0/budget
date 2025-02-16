from datetime import datetime
from typing import Optional, Annotated
from pydantic import Field

from .base import BaseSchema

class UserBase(BaseSchema):
    login: Annotated[str, Field(min_length=3, max_length=20)]

class UserCreate(UserBase):
    password: Annotated[str, Field(min_length=5, max_length=255)]

class UserResponse(UserBase):
    id: int
    base_currency_id: int
    created_at: datetime

class UserUpdate(BaseSchema):
    login: Annotated[Optional[str], Field(min_length=3, max_length=20)] = None
    password: Annotated[Optional[str], Field(min_length=5, max_length=255)] = None 
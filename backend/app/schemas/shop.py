from typing import Optional, Annotated
from pydantic import Field

from .base import BaseSchema

class ShopBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]

class ShopCreate(ShopBase):
    pass

class ShopResponse(ShopBase):
    id: int
    user_id: int

class ShopUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None 
from decimal import Decimal
from typing import Optional, Annotated
from pydantic import Field, BaseModel, ConfigDict

MONETARY_FIELD = Annotated[Decimal, Field(max_digits=15, decimal_places=2)]
OPTIONAL_MONETARY_FIELD = Annotated[Optional[Decimal], Field(max_digits=15, decimal_places=2)]


class BaseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

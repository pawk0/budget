from decimal import Decimal
from typing import Optional, Annotated
from pydantic import Field

MONETARY_FIELD = Annotated[Decimal, Field(max_digits=15, decimal_places=2)]
OPTIONAL_MONETARY_FIELD = Annotated[Optional[Decimal], Field(max_digits=15, decimal_places=2)] 
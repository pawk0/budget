from typing import Literal

from .base import BaseSchema


class HealthResponse(BaseSchema):
    status: Literal["ok"]

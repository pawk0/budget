from .base import BaseSchema


class ErrorResponse(BaseSchema):
    """The body of every error response except 422, whose `detail` lists the invalid fields instead."""

    detail: str

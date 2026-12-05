"""Errors raised by the data layer.

They carry no HTTP details; main.py maps each one to a response status.
"""


class AppError(Exception):
    """Base class for expected, user-facing errors."""

    def __init__(self, detail: str) -> None:
        super().__init__(detail)
        self.detail = detail


class NotFoundError(AppError):
    """The requested object does not exist or does not belong to the user."""


class InvalidInputError(AppError):
    """The request is well-formed but breaks a rule: bad reference, duplicate, or forbidden change."""

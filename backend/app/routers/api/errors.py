"""Error responses to declare in a route's `responses`, for the OpenAPI schema.

Authenticated routes get their usual errors without declaring them (see `add_error_responses` in main.py). Declare
the rest here: those of public routes, and a 400 from a DELETE, which the rules don't assume.
"""

from typing import Any

from ...schemas.error import ErrorResponse


def error_response(description: str) -> dict[str, Any]:
    """A `responses` entry for an error with an ErrorResponse body, e.g. `{400: error_response("Login taken")}`."""
    return {"model": ErrorResponse, "description": description}


# For a DELETE refused while other objects refer to the one being deleted.
IN_USE: dict[int | str, dict[str, Any]] = {
    400: error_response("Still in use: something refers to it, so it cannot be deleted")
}

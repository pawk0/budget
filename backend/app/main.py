import asyncio
from contextlib import asynccontextmanager
from typing import Any, override

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from .config import BACKEND_CORS_ORIGINS
from .database import create_db_and_tables
from .exceptions import AppError, InvalidInputError, NotFoundError
from .routers.api import router as api_router
from .schemas.error import ErrorResponse

# HTTP status for each data-layer error; subclasses match their nearest listed base.
ERROR_STATUS_CODES: dict[type[AppError], int] = {
    NotFoundError: status.HTTP_404_NOT_FOUND,
    InvalidInputError: status.HTTP_400_BAD_REQUEST,
}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Run synchronous database setup in a thread pool
    await asyncio.to_thread(create_db_and_tables)
    yield  # Separates startup from shutdown code


def operation_id(route: APIRoute) -> str:
    """A route's OpenAPI operation id: its function's name, which a generated client uses for the method."""
    return route.name


# The errors an authenticated route can answer with, by the rules in `add_error_responses`.
UNAUTHORIZED = "Not logged in, or the token is invalid or has expired"
NOT_FOUND = "Not found: no such object among the user's own"
BAD_REQUEST = "Invalid input, e.g. a name already taken or a reference to an object that does not exist"


def add_error_responses(schema: dict[str, Any]) -> None:
    """Declare in `schema` the errors each authenticated operation can answer with, unless the route declared them.

    Every one can answer 401; one with an id in its path 404, when there is no such object; a POST or PATCH 400, when
    the request breaks a rule the 422 checks don't cover. A DELETE that can be refused declares its 400 itself. The
    public routes (see their `responses`) are left alone.
    """
    reference = {"$ref": "#/components/schemas/ErrorResponse"}
    schema["components"]["schemas"].setdefault("ErrorResponse", ErrorResponse.model_json_schema())
    for path, operations in schema["paths"].items():
        for method, operation in operations.items():
            if "security" not in operation:
                continue
            errors = {"401": UNAUTHORIZED}
            if "{" in path:
                errors["404"] = NOT_FOUND
            if method in {"post", "patch"}:
                errors["400"] = BAD_REQUEST
            responses: dict[str, Any] = operation["responses"]
            for code, description in errors.items():
                responses.setdefault(
                    code, {"description": description, "content": {"application/json": {"schema": reference}}}
                )
            operation["responses"] = dict(sorted(responses.items()))


class BudgetAPI(FastAPI):
    @override
    def openapi(self) -> dict[str, Any]:
        """The OpenAPI schema, with the error responses `add_error_responses` declares."""
        is_new = self.openapi_schema is None
        schema = super().openapi()
        if is_new:
            add_error_responses(schema)
        return schema


app = BudgetAPI(
    title="Budget API",
    description="API for personal budget management",
    version="1.0.0",
    lifespan=lifespan,
    generate_unique_id_function=operation_id,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppError)
async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
    status_code = next(
        (code for cls in type(exc).__mro__ if (code := ERROR_STATUS_CODES.get(cls)) is not None),
        status.HTTP_400_BAD_REQUEST,
    )
    return JSONResponse(status_code=status_code, content={"detail": exc.detail})


# Include routers
app.include_router(api_router)

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import BACKEND_CORS_ORIGINS
from .database import create_db_and_tables
from .exceptions import AppError, InvalidInputError, NotFoundError
from .routers.api import router as api_router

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


app = FastAPI(
    title="Budget API",
    description="API for personal budget management",
    version="1.0.0",
    lifespan=lifespan,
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

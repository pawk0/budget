import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import BACKEND_CORS_ORIGINS
from .database import create_db_and_tables
from .routers import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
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


# Include routers
app.include_router(api_router)

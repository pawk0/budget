# main.py

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from contextlib import asynccontextmanager
import asyncio

from .routers import api_router
from .database import create_db_and_tables
from .config import BACKEND_CORS_ORIGINS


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


# Include routers (no changes here)
@app.post("/token", include_in_schema=False)  # Temporary fix for swagger auth
def redirect_to_new():
    return RedirectResponse(url="/api/token", status_code=308)


app.include_router(api_router)

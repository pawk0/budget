# main.py

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio
from .database import create_db_and_tables
from .api import (
    auth, users, currencies, account_groups,
    bank_accounts, product_categories, products, shops,
    income_categories, incomes, transfers, expenses, tags
)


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

# CORS configuration remains unchanged
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers (no changes here)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(currencies.router)
app.include_router(account_groups.router)
app.include_router(bank_accounts.router)
app.include_router(product_categories.router)
app.include_router(products.router)
app.include_router(shops.router)
app.include_router(income_categories.router)
app.include_router(incomes.router)
app.include_router(transfers.router)
app.include_router(expenses.router)
app.include_router(tags.router)

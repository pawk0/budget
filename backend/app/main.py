from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .database import create_db_and_tables
from .api import (
    auth, users, currencies, account_groups,
    bank_accounts, cards, product_categories, products, shops,
    income_categories, incomes, transfers, expenses, tags
)

app = FastAPI(
    title="Budget API",
    description="API for personal budget management",
    version="1.0.0",
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # TODO: Configure for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create database tables on startup
@app.on_event("startup")
def on_startup():
    create_db_and_tables()

# Include routers
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(currencies.router)
app.include_router(account_groups.router)
app.include_router(bank_accounts.router)
app.include_router(cards.router)
app.include_router(product_categories.router)
app.include_router(products.router)
app.include_router(shops.router)
app.include_router(income_categories.router)
app.include_router(incomes.router)
app.include_router(transfers.router)
app.include_router(expenses.router)
app.include_router(tags.router)

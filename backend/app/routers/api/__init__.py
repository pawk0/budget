from fastapi import APIRouter

from . import (
    account_groups,
    auth,
    bank_accounts,
    currencies,
    expenses,
    health,
    income_categories,
    incomes,
    liabilities,
    liability_categories,
    product_categories,
    products,
    shops,
    summaries,
    tags,
    transfers,
    users,
)

router = APIRouter(prefix="/api")

router.include_router(health.router)
router.include_router(auth.router)
router.include_router(users.router)
router.include_router(currencies.router)
router.include_router(account_groups.router)
router.include_router(bank_accounts.router)
router.include_router(product_categories.router)
router.include_router(products.router)
router.include_router(shops.router)
router.include_router(income_categories.router)
router.include_router(incomes.router)
router.include_router(transfers.router)
router.include_router(expenses.router)
router.include_router(tags.router)
router.include_router(liability_categories.router)
router.include_router(liabilities.router)
router.include_router(summaries.router)

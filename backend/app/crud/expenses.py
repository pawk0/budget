from sqlalchemy.orm import Session, joinedload, selectinload

from ..exceptions import InvalidInputError
from ..models.bank_account import BankAccount
from ..models.currency import Currency
from ..models.expense import Expense, ExpenseItem, ExpensePaymentSplit
from ..models.product import Product, ProductCategory
from ..models.shop import Shop
from ..schemas.expense import ExpenseCreate, ExpenseListQuery, ExpensePage, ExpenseUpdate
from .common import (
    apply_update,
    category_subtree_ids,
    get_owned,
    has_related,
    is_updating,
    list_transactions,
    require_ref,
    require_refs,
    updated_value,
)
from .tag_associations import owned_tags


def get_expense(session: Session, user_id: int, expense_id: int) -> Expense:
    """Get a specific expense by ID for a user."""
    return get_owned(session, Expense, user_id, expense_id, "Expense not found")


def get_expenses(session: Session, user_id: int, query: ExpenseListQuery) -> ExpensePage:
    """A page of the user's expenses that match `query`."""
    criteria = []
    if query.shop_id is not None:
        criteria.append(Expense.shop_id == query.shop_id)
    if query.bank_account_id is not None:
        criteria.append(Expense.expense_payment_splits.any(bank_account_id=query.bank_account_id))
    if query.product_category_id is not None:
        category_ids = category_subtree_ids(session, ProductCategory, user_id, query.product_category_id)
        criteria.append(
            Expense.expense_items.any(ExpenseItem.product.has(Product.product_category_id.in_(category_ids)))
        )
    return list_transactions(
        session,
        Expense,
        ExpensePage,
        user_id,
        Expense.expense_date,
        query,
        criteria,
        # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
        options=(
            joinedload(Expense.user),
            joinedload(Expense.transaction_currency),
            selectinload(Expense.expense_payment_splits).joinedload(ExpensePaymentSplit.bank_account),
            selectinload(Expense.expense_items),
            selectinload(Expense.tags),
        ),
    )


def validate_expense_data(
    session: Session, user_id: int, shop_id: int, transaction_currency_id: int
) -> tuple[Shop, Currency]:
    """Validate shop and currency belong to user."""
    shop = require_ref(session, Shop, user_id, shop_id, "shop")
    currency = require_ref(session, Currency, user_id, transaction_currency_id, "currency")
    return shop, currency


def create_expense(session: Session, user_id: int, expense: ExpenseCreate) -> Expense:
    """Add a new expense with its tags, items and payment splits, for the caller to commit together.

    Checks every reference before adding anything, so a refused request leaves nothing behind. The body's schema has
    already refused a product or an account that comes twice.
    """
    validate_expense_data(session, user_id, expense.shop_id, expense.transaction_currency_id)
    require_refs(session, Product, user_id, {item.product_id for item in expense.items}, "product")
    require_refs(
        session, BankAccount, user_id, {split.bank_account_id for split in expense.payment_splits}, "bank account"
    )
    tags = owned_tags(session, user_id, expense.tag_ids)

    db_expense = Expense(
        user_id=user_id,
        **expense.model_dump(exclude={"tag_ids", "items", "payment_splits"}),
        tags=tags,
        expense_items=[ExpenseItem(user_id=user_id, **item.model_dump()) for item in expense.items],
        expense_payment_splits=[
            ExpensePaymentSplit(user_id=user_id, **split.model_dump()) for split in expense.payment_splits
        ],
    )
    session.add(db_expense)
    return db_expense


def update_expense(session: Session, user_id: int, expense_id: int, expense_update: ExpenseUpdate) -> Expense:
    """Update an expense."""
    db_expense = get_expense(session, user_id, expense_id)

    if is_updating(expense_update, "shop_id", "transaction_currency_id"):
        validate_expense_data(
            session,
            user_id,
            updated_value(expense_update, db_expense, "shop_id"),
            updated_value(expense_update, db_expense, "transaction_currency_id"),
        )

    # Items and payment splits store amounts in the expense's currency; changing it would silently reinterpret them.
    new_currency_id = updated_value(expense_update, db_expense, "transaction_currency_id")
    if new_currency_id != db_expense.transaction_currency_id and (
        has_related(session, Expense.expense_items, db_expense.id)
        or has_related(session, Expense.expense_payment_splits, db_expense.id)
    ):
        raise InvalidInputError("Cannot change the currency of an expense that has items or payment splits")

    apply_update(db_expense, expense_update)
    return db_expense


def delete_expense(session: Session, user_id: int, expense_id: int) -> None:
    """Delete an expense.

    This will automatically delete:
    - All expense items
    - All expense payment splits
    - All expense tags (via cascade)
    """
    db_expense = get_expense(session, user_id, expense_id)
    session.delete(db_expense)

from collections.abc import Sequence

from sqlalchemy.orm import Session, joinedload, selectinload

from ..exceptions import InvalidInputError
from ..models.bank_account import BankAccount
from ..models.currency import Currency
from ..models.expense import Expense, ExpenseItem, ExpensePaymentSplit
from ..models.product import Product, ProductCategory
from ..models.shop import Shop
from ..schemas.expense import (
    ExpenseCreate,
    ExpenseItemCreate,
    ExpenseListQuery,
    ExpensePage,
    ExpensePaymentSplitCreate,
    ExpenseUpdate,
)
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
    require_children(session, user_id, expense.items, expense.payment_splits)
    tags = owned_tags(session, user_id, expense.tag_ids)

    db_expense = Expense(
        user_id=user_id,
        **expense.model_dump(exclude={"tag_ids", "items", "payment_splits"}),
        tags=tags,
        expense_items=build_items(user_id, expense.items),
        expense_payment_splits=build_splits(user_id, expense.payment_splits),
    )
    session.add(db_expense)
    return db_expense


def require_children(
    session: Session,
    user_id: int,
    items: Sequence[ExpenseItemCreate] | None,
    splits: Sequence[ExpensePaymentSplitCreate] | None,
) -> None:
    """Refuse items of products, or payment splits from accounts, that are not the user's."""
    require_refs(session, Product, user_id, {item.product_id for item in items or ()}, "product")
    require_refs(session, BankAccount, user_id, {split.bank_account_id for split in splits or ()}, "bank account")


def build_items(user_id: int, items: Sequence[ExpenseItemCreate]) -> list[ExpenseItem]:
    return [ExpenseItem(user_id=user_id, **item.model_dump()) for item in items]


def build_splits(user_id: int, splits: Sequence[ExpensePaymentSplitCreate]) -> list[ExpensePaymentSplit]:
    return [ExpensePaymentSplit(user_id=user_id, **split.model_dump()) for split in splits]


def update_expense(session: Session, user_id: int, expense_id: int, expense_update: ExpenseUpdate) -> Expense:
    """Update an expense, replacing its tags, items or payment splits with each list the update sends.

    As in `create_expense`, every reference is checked before anything changes.
    """
    db_expense = get_expense(session, user_id, expense_id)

    if is_updating(expense_update, "shop_id", "transaction_currency_id"):
        validate_expense_data(
            session,
            user_id,
            updated_value(expense_update, db_expense, "shop_id"),
            updated_value(expense_update, db_expense, "transaction_currency_id"),
        )

    # Items and payment splits store amounts in the expense's currency; changing it would silently reinterpret those
    # it keeps. Those the update replaces are given in the new currency.
    new_currency_id = updated_value(expense_update, db_expense, "transaction_currency_id")
    if new_currency_id != db_expense.transaction_currency_id and (
        (not is_updating(expense_update, "items") and has_related(session, Expense.expense_items, db_expense.id))
        or (
            not is_updating(expense_update, "payment_splits")
            and has_related(session, Expense.expense_payment_splits, db_expense.id)
        )
    ):
        raise InvalidInputError(
            "Cannot change the currency of an expense without replacing its items and payment splits"
        )

    require_children(session, user_id, expense_update.items, expense_update.payment_splits)
    if expense_update.tag_ids is not None:
        db_expense.tags = owned_tags(session, user_id, expense_update.tag_ids)
    # The old rows are deleted before the new ones are added, as a product or an account may be in both, and each may
    # be in an expense only once.
    if expense_update.items is not None:
        db_expense.expense_items.clear()
    if expense_update.payment_splits is not None:
        db_expense.expense_payment_splits.clear()
    session.flush()
    if expense_update.items is not None:
        db_expense.expense_items = build_items(user_id, expense_update.items)
    if expense_update.payment_splits is not None:
        db_expense.expense_payment_splits = build_splits(user_id, expense_update.payment_splits)

    apply_update(
        db_expense, expense_update.model_dump(exclude_unset=True, exclude={"tag_ids", "items", "payment_splits"})
    )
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

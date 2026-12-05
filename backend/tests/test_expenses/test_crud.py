from datetime import UTC, datetime
from decimal import Decimal

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.expense_items import (
    create_expense_item,
    delete_expense_item,
    get_expense_item,
    get_expense_items,
    update_expense_item,
)
from backend.app.crud.expense_payment_splits import (
    create_expense_payment_split,
    delete_expense_payment_split,
    get_expense_payment_split,
    get_expense_payment_splits,
    update_expense_payment_split,
)
from backend.app.crud.expenses import create_expense, delete_expense, get_expense, get_expenses, update_expense
from backend.app.models import AccountGroup, BankAccount, Product, ProductCategory, Shop, User
from backend.app.schemas import (
    ExpenseCreate,
    ExpenseItemCreate,
    ExpenseItemUpdate,
    ExpensePaymentSplitCreate,
    ExpensePaymentSplitUpdate,
    ExpenseUpdate,
)


@pytest.fixture
def test_setup(session: Session, test_user: User):
    shop = Shop(user_id=test_user.id, name="Expense Shop")
    session.add(shop)
    group = AccountGroup(user_id=test_user.id, name="Expense Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id, name="Expense Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(account)
    cat = ProductCategory(user_id=test_user.id, name="Expense Cat")
    session.add(cat)
    session.flush()
    product = Product(
        user_id=test_user.id,
        name="Expense Prod",
        product_category_id=cat.id,
        package_size=Decimal("1"),
        unit="pcs",
        barcode=None,
    )
    session.add(product)
    session.commit()
    return shop, account, product


def test_expense_crud(session: Session, test_user: User, test_setup):
    shop, account, product = test_setup
    expense_in = ExpenseCreate(
        shop_id=shop.id, transaction_currency_id=test_user.base_currency_id, expense_date=datetime.now(UTC)
    )
    expense = create_expense(session, test_user.id, expense_in)
    session.commit()
    session.refresh(expense)

    assert expense.shop_id == shop.id
    assert len(get_expenses(session, test_user.id)) >= 1

    updated = update_expense(session, test_user.id, expense.id, ExpenseUpdate(note="Updated"))
    session.commit()
    assert updated.note == "Updated"

    # Test update shop and currency
    update_expense(
        session,
        test_user.id,
        expense.id,
        ExpenseUpdate(shop_id=shop.id, transaction_currency_id=test_user.base_currency_id),
    )

    # Test update expense that doesn't exist
    with pytest.raises(HTTPException) as exc:
        update_expense(session, test_user.id, 999, ExpenseUpdate(note="Missing"))
    assert exc.value.status_code == 404

    # Test invalid shop
    with pytest.raises(HTTPException) as exc:
        create_expense(
            session,
            test_user.id,
            ExpenseCreate(
                shop_id=999, transaction_currency_id=test_user.base_currency_id, expense_date=datetime.now(UTC)
            ),
        )
    assert "Invalid shop" in exc.value.detail

    # Test invalid currency
    with pytest.raises(HTTPException) as exc:
        create_expense(
            session,
            test_user.id,
            ExpenseCreate(shop_id=shop.id, transaction_currency_id=999, expense_date=datetime.now(UTC)),
        )
    assert "Invalid currency" in exc.value.detail


def test_expense_item_crud(session: Session, test_user: User, test_setup):
    shop, account, product = test_setup
    expense = create_expense(
        session,
        test_user.id,
        ExpenseCreate(
            shop_id=shop.id, transaction_currency_id=test_user.base_currency_id, expense_date=datetime.now(UTC)
        ),
    )
    session.commit()

    item_in = ExpenseItemCreate(product_id=product.id, quantity=Decimal("2"), unit_price=Decimal("10"))
    item = create_expense_item(session, test_user.id, expense.id, item_in)
    session.commit()

    assert item.product_id == product.id
    assert len(get_expense_items(session, test_user.id, expense.id)) == 1

    # get_expense_item
    fetched = get_expense_item(session, test_user.id, expense.id, item.id)
    assert fetched.id == item.id

    # update_expense_item
    updated = update_expense_item(session, test_user.id, expense.id, item.id, ExpenseItemUpdate(quantity=Decimal("3")))
    session.commit()
    assert updated.quantity == Decimal("3")

    # Test update expense item that doesn't exist
    with pytest.raises(HTTPException) as exc:
        update_expense_item(session, test_user.id, expense.id, 999, ExpenseItemUpdate(quantity=Decimal("5")))
    assert exc.value.status_code == 404

    # update_expense_item with new product
    product2 = Product(
        user_id=test_user.id,
        name="Prod 2",
        product_category_id=product.product_category_id,
        package_size=Decimal("1"),
        unit="pcs",
        barcode=None,
    )
    session.add(product2)
    session.commit()
    update_expense_item(session, test_user.id, expense.id, item.id, ExpenseItemUpdate(product_id=product2.id))

    # Duplicate product in expense
    with pytest.raises(HTTPException) as exc:
        create_expense_item(
            session,
            test_user.id,
            expense.id,
            ExpenseItemCreate(product_id=product2.id, quantity=Decimal("1"), unit_price=Decimal("1")),
        )
    assert "already exists" in exc.value.detail

    # Test update_expense_item conflict
    # We need another item to conflict with.
    create_expense_item(
        session,
        test_user.id,
        expense.id,
        ExpenseItemCreate(product_id=product.id, quantity=Decimal("1"), unit_price=Decimal("1")),
    )
    session.commit()
    with pytest.raises(HTTPException) as exc:
        update_expense_item(session, test_user.id, expense.id, item.id, ExpenseItemUpdate(product_id=product.id))
    assert "already exists" in exc.value.detail

    # Test invalid product in create_expense_item
    with pytest.raises(HTTPException) as exc:
        create_expense_item(
            session,
            test_user.id,
            expense.id,
            ExpenseItemCreate(product_id=999, quantity=Decimal("1"), unit_price=Decimal("1")),
        )
    assert "Invalid product" in exc.value.detail

    # Test invalid expense in create_expense_item
    with pytest.raises(HTTPException) as exc:
        create_expense_item(
            session,
            test_user.id,
            999,
            ExpenseItemCreate(product_id=product.id, quantity=Decimal("1"), unit_price=Decimal("1")),
        )
    assert "Invalid expense" in exc.value.detail


def test_update_expense_item_invalid_product(session: Session, test_user: User, test_setup):
    shop, account, product = test_setup
    expense = create_expense(
        session,
        test_user.id,
        ExpenseCreate(
            shop_id=shop.id, transaction_currency_id=test_user.base_currency_id, expense_date=datetime.now(UTC)
        ),
    )
    session.commit()

    item_in = ExpenseItemCreate(product_id=product.id, quantity=Decimal("2"), unit_price=Decimal("10"))
    item = create_expense_item(session, test_user.id, expense.id, item_in)
    session.commit()

    # Test update_expense_item with non-existent product
    with pytest.raises(HTTPException) as exc:
        update_expense_item(session, test_user.id, expense.id, item.id, ExpenseItemUpdate(product_id=999))
    assert exc.value.status_code == 400
    assert "Invalid product" in exc.value.detail

    # Test update_expense_item with product belonging to another user
    other_user = User(login="otheruser", password_hash="hash")
    session.add(other_user)
    session.flush()
    other_product = Product(
        user_id=other_user.id,
        name="Other Prod",
        product_category_id=product.product_category_id,
        package_size=Decimal("1"),
        unit="pcs",
    )
    session.add(other_product)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_expense_item(session, test_user.id, expense.id, item.id, ExpenseItemUpdate(product_id=other_product.id))
    assert exc.value.status_code == 400
    assert "Invalid product" in exc.value.detail


def test_expense_payment_split_crud(session: Session, test_user: User, test_setup):
    shop, account, product = test_setup
    expense = create_expense(
        session,
        test_user.id,
        ExpenseCreate(
            shop_id=shop.id, transaction_currency_id=test_user.base_currency_id, expense_date=datetime.now(UTC)
        ),
    )
    session.commit()

    split_in = ExpensePaymentSplitCreate(
        bank_account_id=account.id,
        amount_in_transaction_currency=Decimal("20"),
        amount_in_bank_account_currency=Decimal("20"),
    )
    split = create_expense_payment_split(session, test_user.id, expense.id, split_in)
    session.commit()

    assert split.bank_account_id == account.id
    assert len(get_expense_payment_splits(session, test_user.id, expense.id)) == 1

    # get_expense_payment_split
    fetched = get_expense_payment_split(session, test_user.id, expense.id, split.id)
    assert fetched.id == split.id

    # update_expense_payment_split
    updated = update_expense_payment_split(
        session,
        test_user.id,
        expense.id,
        split.id,
        ExpensePaymentSplitUpdate(amount_in_transaction_currency=Decimal("25")),
    )
    session.commit()
    assert updated.amount_in_transaction_currency == Decimal("25")

    # Test duplicate expense payment split
    with pytest.raises(HTTPException) as exc:
        create_expense_payment_split(
            session,
            test_user.id,
            expense.id,
            ExpensePaymentSplitCreate(
                bank_account_id=account.id,
                amount_in_transaction_currency=Decimal("10"),
                amount_in_bank_account_currency=Decimal("10"),
            ),
        )
    assert exc.value.status_code == 400
    assert "Bank account already has a payment split for this expense" in exc.value.detail

    # Test update to duplicate expense payment split
    # Create another bank account and a split for it
    group = AccountGroup(user_id=test_user.id, name="Expense Group 2")
    session.add(group)
    session.flush()
    account2 = BankAccount(
        user_id=test_user.id,
        name="Expense Acc 2",
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
    )
    session.add(account2)
    session.flush()

    split2 = create_expense_payment_split(
        session,
        test_user.id,
        expense.id,
        ExpensePaymentSplitCreate(
            bank_account_id=account2.id,
            amount_in_transaction_currency=Decimal("10"),
            amount_in_bank_account_currency=Decimal("10"),
        ),
    )
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_expense_payment_split(
            session, test_user.id, expense.id, split2.id, ExpensePaymentSplitUpdate(bank_account_id=account.id)
        )
    assert exc.value.status_code == 400
    assert "Bank account already has a payment split for this expense" in exc.value.detail

    # Test update expense payment split that doesn't exist
    with pytest.raises(HTTPException) as exc:
        update_expense_payment_split(
            session,
            test_user.id,
            expense.id,
            999,
            ExpensePaymentSplitUpdate(amount_in_transaction_currency=Decimal("30")),
        )
    assert exc.value.status_code == 404

    # Test invalid bank account in create_expense_payment_split
    with pytest.raises(HTTPException) as exc:
        create_expense_payment_split(
            session,
            test_user.id,
            expense.id,
            ExpensePaymentSplitCreate(
                bank_account_id=999,
                amount_in_transaction_currency=Decimal("10"),
                amount_in_bank_account_currency=Decimal("10"),
            ),
        )
    assert "Invalid bank account" in exc.value.detail

    # Test invalid expense in create_expense_payment_split
    with pytest.raises(HTTPException) as exc:
        create_expense_payment_split(
            session,
            test_user.id,
            999,
            ExpensePaymentSplitCreate(
                bank_account_id=account.id,
                amount_in_transaction_currency=Decimal("10"),
                amount_in_bank_account_currency=Decimal("10"),
            ),
        )
    assert "Invalid expense" in exc.value.detail


def test_delete_expense_cascade(session: Session, test_user: User, test_setup):
    shop, account, product = test_setup
    expense = create_expense(
        session,
        test_user.id,
        ExpenseCreate(
            shop_id=shop.id, transaction_currency_id=test_user.base_currency_id, expense_date=datetime.now(UTC)
        ),
    )
    session.commit()

    item = create_expense_item(
        session,
        test_user.id,
        expense.id,
        ExpenseItemCreate(product_id=product.id, quantity=Decimal("1"), unit_price=Decimal("10")),
    )
    split = create_expense_payment_split(
        session,
        test_user.id,
        expense.id,
        ExpensePaymentSplitCreate(
            bank_account_id=account.id,
            amount_in_transaction_currency=Decimal("10"),
            amount_in_bank_account_currency=Decimal("10"),
        ),
    )
    session.commit()

    # Test delete item
    delete_expense_item(session, test_user.id, expense.id, item.id)
    # Test delete split
    delete_expense_payment_split(session, test_user.id, expense.id, split.id)
    session.commit()

    delete_expense(session, test_user.id, expense.id)
    session.commit()

    with pytest.raises(HTTPException):
        get_expense(session, test_user.id, expense.id)

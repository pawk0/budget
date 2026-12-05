from decimal import Decimal

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.products import create_product, delete_product, get_product, get_products, update_product
from backend.app.models import Expense, ExpenseItem, ProductCategory, Shop, User
from backend.app.schemas import ProductCreate, ProductUpdate


@pytest.fixture
def test_cat(session: Session, test_user: User):
    cat = ProductCategory(user_id=test_user.id, name="Test Cat")
    session.add(cat)
    session.commit()
    session.refresh(cat)
    return cat


def test_create_product_crud(session: Session, test_user: User, test_cat: ProductCategory):
    product_in = ProductCreate(
        name="Milk", barcode="123456", product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="L"
    )
    product = create_product(session, test_user.id, product_in)
    session.commit()
    session.refresh(product)

    assert product.name == "Milk"
    assert product.barcode == "123456"


def test_create_duplicate_product_name_crud(session: Session, test_user: User, test_cat: ProductCategory):
    product_in = ProductCreate(
        name="Milk", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="L"
    )
    create_product(session, test_user.id, product_in)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        create_product(session, test_user.id, product_in)
    assert exc.value.status_code == 400


def test_create_duplicate_product_barcode_crud(session: Session, test_user: User, test_cat: ProductCategory):
    create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Milk", barcode="123456", product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="L"
        ),
    )
    session.commit()

    with pytest.raises(HTTPException) as exc:
        create_product(
            session,
            test_user.id,
            ProductCreate(
                name="Bread", barcode="123456", product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="L"
            ),
        )
    assert exc.value.status_code == 400


def test_get_product_crud(session: Session, test_user: User, test_cat: ProductCategory):
    product = create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Get Me", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="pcs"
        ),
    )
    session.commit()

    fetched = get_product(session, test_user.id, product.id)
    assert fetched.id == product.id


def test_get_products_crud(session: Session, test_user: User, test_cat: ProductCategory):
    create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Prod 1", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="pcs"
        ),
    )
    session.commit()

    products = get_products(session, test_user.id)
    assert len(products) >= 1


def test_update_product_crud(session: Session, test_user: User, test_cat: ProductCategory):
    product = create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Old Name", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="pcs"
        ),
    )
    session.commit()

    cat2 = ProductCategory(user_id=test_user.id, name="Cat 2")
    session.add(cat2)
    session.commit()

    updated = update_product(
        session, test_user.id, product.id, ProductUpdate(name="New Name", product_category_id=cat2.id)
    )
    session.commit()
    assert updated.name == "New Name"
    assert updated.product_category_id == cat2.id


def test_update_product_barcode_none_crud(session: Session, test_user: User, test_cat: ProductCategory):
    product = create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Milk", barcode="123456", product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="L"
        ),
    )
    session.commit()

    # In ProductUpdate, barcode="" is not allowed by min_length=3 if it's a string.
    # But update_product handles key == 'barcode' and value == "" by setting it to None.
    # However, Pydantic validation happens first.
    # If I want to set it to None, I should pass None if allowed, or something that bypasses min_length if handled.
    # Let's check ProductUpdate: barcode: Annotated[Optional[str], Field(min_length=3, max_length=50)] = None
    # So passing None should work.
    updated = update_product(session, test_user.id, product.id, ProductUpdate(barcode=None))
    session.commit()
    assert updated.barcode is None


def test_update_product_barcode_empty_string_crud(session: Session, test_user: User, test_cat: ProductCategory):
    product = create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Milk", barcode="123456", product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="L"
        ),
    )
    session.commit()

    class MockUpdate:
        def model_dump(self, exclude_unset=False):
            return {"barcode": ""}

        product_category_id = None
        name = None
        barcode = ""
        package_size = None
        unit = None

    updated = update_product(session, test_user.id, product.id, MockUpdate())
    session.commit()
    assert updated.barcode is None


def test_update_product_conflict_crud(session: Session, test_user: User, test_cat: ProductCategory):
    create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Prod 1", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="pcs"
        ),
    )
    p2 = create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Prod 2", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="pcs"
        ),
    )
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_product(session, test_user.id, p2.id, ProductUpdate(name="Prod 1"))
    assert exc.value.status_code == 400


def test_delete_product_crud(session: Session, test_user: User, test_cat: ProductCategory):
    product = create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Delete Me", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="pcs"
        ),
    )
    session.commit()

    delete_product(session, test_user.id, product.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_product(session, test_user.id, product.id)
    assert exc.value.status_code == 404


def test_delete_product_with_expenses_crud(session: Session, test_user: User, test_cat: ProductCategory):
    product = create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Has Expenses", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="pcs"
        ),
    )
    session.commit()

    shop = Shop(user_id=test_user.id, name="Shop")
    session.add(shop)
    session.flush()
    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=test_user.base_currency_id)
    session.add(expense)
    session.flush()
    item = ExpenseItem(
        user_id=test_user.id,
        expense_id=expense.id,
        product_id=product.id,
        quantity=Decimal("1"),
        unit_price=Decimal("10"),
    )
    session.add(item)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_product(session, test_user.id, product.id)
    assert exc.value.status_code == 400
    assert "associated expense items" in exc.value.detail


def test_check_product_exists_barcode_none(session: Session, test_user: User, test_cat: ProductCategory):
    from backend.app.crud.products import check_product_exists

    create_product(
        session,
        test_user.id,
        ProductCreate(
            name="Milk", barcode=None, product_category_id=test_cat.id, package_size=Decimal("1.0"), unit="L"
        ),
    )
    session.commit()

    # Existing name, barcode=None
    assert check_product_exists(session, test_user.id, "Milk", None, Decimal("1.0"), "L") is True
    # Different name, barcode=None
    assert check_product_exists(session, test_user.id, "Water", None, Decimal("1.0"), "L") is False

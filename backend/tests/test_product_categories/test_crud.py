import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.product_categories import (
    create_product_category,
    delete_product_category,
    get_product_categories,
    get_product_category,
    update_product_category,
)
from backend.app.models import Product, User
from backend.app.schemas import ProductCategoryCreate, ProductCategoryUpdate


def test_create_product_category_crud(session: Session, test_user: User):
    cat_in = ProductCategoryCreate(name="Groceries", note="Food and stuff")
    cat = create_product_category(session, test_user.id, cat_in)
    session.commit()
    session.refresh(cat)

    assert cat.name == "Groceries"
    assert cat.user_id == test_user.id


def test_create_duplicate_product_category_crud(session: Session, test_user: User):
    cat_in = ProductCategoryCreate(name="Groceries")
    create_product_category(session, test_user.id, cat_in)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        create_product_category(session, test_user.id, cat_in)
    assert exc.value.status_code == 400


def test_get_product_category_crud(session: Session, test_user: User):
    cat = create_product_category(session, test_user.id, ProductCategoryCreate(name="Get Me"))
    session.commit()

    fetched = get_product_category(session, test_user.id, cat.id)
    assert fetched.id == cat.id


def test_get_product_categories_crud(session: Session, test_user: User):
    create_product_category(session, test_user.id, ProductCategoryCreate(name="Cat 1"))
    create_product_category(session, test_user.id, ProductCategoryCreate(name="Cat 2"))
    session.commit()

    cats = get_product_categories(session, test_user.id)
    assert len(cats) >= 2


def test_update_product_category_crud(session: Session, test_user: User):
    cat = create_product_category(session, test_user.id, ProductCategoryCreate(name="Old Name"))
    session.commit()

    updated = update_product_category(session, test_user.id, cat.id, ProductCategoryUpdate(name="New Name"))
    session.commit()
    assert updated.name == "New Name"


def test_update_product_category_duplicate_crud(session: Session, test_user: User):
    create_product_category(session, test_user.id, ProductCategoryCreate(name="Cat 1"))
    cat2 = create_product_category(session, test_user.id, ProductCategoryCreate(name="Cat 2"))
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_product_category(session, test_user.id, cat2.id, ProductCategoryUpdate(name="Cat 1"))
    assert exc.value.status_code == 400


def test_delete_product_category_crud(session: Session, test_user: User):
    cat = create_product_category(session, test_user.id, ProductCategoryCreate(name="Delete Me"))
    session.commit()

    delete_product_category(session, test_user.id, cat.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_product_category(session, test_user.id, cat.id)
    assert exc.value.status_code == 404


def test_delete_product_category_with_products_crud(session: Session, test_user: User):
    cat = create_product_category(session, test_user.id, ProductCategoryCreate(name="Has Products"))
    session.commit()

    from decimal import Decimal

    product = Product(
        user_id=test_user.id, name="Milk", product_category_id=cat.id, package_size=Decimal("1.0"), unit="L"
    )
    session.add(product)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_product_category(session, test_user.id, cat.id)
    assert exc.value.status_code == 400
    assert "has products" in exc.value.detail


def test_create_product_category_with_parent(session: Session, test_user: User):
    parent_cat = create_product_category(session, test_user.id, ProductCategoryCreate(name="Parent Cat"))
    session.commit()

    child_cat = create_product_category(
        session, test_user.id, ProductCategoryCreate(name="Child Cat", parent_id=parent_cat.id)
    )
    session.commit()

    assert child_cat.parent_id == parent_cat.id


def test_create_product_category_invalid_parent(session: Session, test_user: User):
    with pytest.raises(HTTPException) as exc:
        create_product_category(session, test_user.id, ProductCategoryCreate(name="Child Cat", parent_id=9999))
    assert exc.value.status_code == 404


def test_update_product_category_parent(session: Session, test_user: User):
    cat1 = create_product_category(session, test_user.id, ProductCategoryCreate(name="Cat 1"))
    cat2 = create_product_category(session, test_user.id, ProductCategoryCreate(name="Cat 2"))
    session.commit()

    updated = update_product_category(session, test_user.id, cat2.id, ProductCategoryUpdate(parent_id=cat1.id))
    session.commit()
    assert updated.parent_id == cat1.id


def test_update_product_category_circular_reference(session: Session, test_user: User):
    parent_cat = create_product_category(session, test_user.id, ProductCategoryCreate(name="Parent"))
    session.commit()
    child_cat = create_product_category(
        session, test_user.id, ProductCategoryCreate(name="Child", parent_id=parent_cat.id)
    )
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_product_category(session, test_user.id, parent_cat.id, ProductCategoryUpdate(parent_id=child_cat.id))
    assert exc.value.status_code == 400
    assert "circular reference" in exc.value.detail


def test_delete_product_category_with_subcategories(session: Session, test_user: User):
    parent_cat = create_product_category(session, test_user.id, ProductCategoryCreate(name="Parent to Delete"))
    session.commit()
    create_product_category(session, test_user.id, ProductCategoryCreate(name="Child Node", parent_id=parent_cat.id))
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_product_category(session, test_user.id, parent_cat.id)
    assert exc.value.status_code == 400
    assert "subcategories" in exc.value.detail

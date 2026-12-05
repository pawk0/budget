import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.income_categories import (
    create_income_category,
    delete_income_category,
    get_income_categories,
    get_income_category,
    update_income_category,
)
from backend.app.models import AccountGroup, BankAccount, Income, User
from backend.app.schemas import IncomeCategoryCreate, IncomeCategoryUpdate


def test_create_income_category_crud(session: Session, test_user: User):
    cat_in = IncomeCategoryCreate(name="Salary", note="Monthly salary")
    cat = create_income_category(session, test_user.id, cat_in)
    session.commit()
    session.refresh(cat)

    assert cat.name == "Salary"
    assert cat.user_id == test_user.id


def test_create_duplicate_income_category_crud(session: Session, test_user: User):
    cat_in = IncomeCategoryCreate(name="Salary")
    create_income_category(session, test_user.id, cat_in)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        create_income_category(session, test_user.id, cat_in)
    assert exc.value.status_code == 400


def test_get_income_category_crud(session: Session, test_user: User):
    cat = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Get Me"))
    session.commit()

    fetched = get_income_category(session, test_user.id, cat.id)
    assert fetched.id == cat.id


def test_get_income_categories_crud(session: Session, test_user: User):
    create_income_category(session, test_user.id, IncomeCategoryCreate(name="Cat 1"))
    create_income_category(session, test_user.id, IncomeCategoryCreate(name="Cat 2"))
    session.commit()

    cats = get_income_categories(session, test_user.id)
    assert len(cats) >= 2


def test_update_income_category_crud(session: Session, test_user: User):
    cat = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Old Name"))
    session.commit()

    updated = update_income_category(session, test_user.id, cat.id, IncomeCategoryUpdate(name="New Name"))
    session.commit()
    assert updated.name == "New Name"


def test_update_income_category_duplicate_crud(session: Session, test_user: User):
    create_income_category(session, test_user.id, IncomeCategoryCreate(name="Cat 1"))
    cat2 = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Cat 2"))
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_income_category(session, test_user.id, cat2.id, IncomeCategoryUpdate(name="Cat 1"))
    assert exc.value.status_code == 400


def test_delete_income_category_crud(session: Session, test_user: User):
    cat = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Delete Me"))
    session.commit()

    delete_income_category(session, test_user.id, cat.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_income_category(session, test_user.id, cat.id)
    assert exc.value.status_code == 404


def test_delete_income_category_with_incomes_crud(session: Session, test_user: User):
    cat = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Has Incomes"))
    session.commit()

    group = AccountGroup(user_id=test_user.id, name="Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id, name="Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(account)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=100,
        amount_in_bank_account_currency=100,
    )
    session.add(income)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_income_category(session, test_user.id, cat.id)
    assert exc.value.status_code == 400
    assert "associated incomes" in exc.value.detail


def test_create_income_category_with_parent(session: Session, test_user: User):
    parent_cat = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Parent Cat"))
    session.commit()

    child_cat = create_income_category(
        session, test_user.id, IncomeCategoryCreate(name="Child Cat", parent_id=parent_cat.id)
    )
    session.commit()

    assert child_cat.parent_id == parent_cat.id


def test_create_income_category_invalid_parent(session: Session, test_user: User):
    with pytest.raises(HTTPException) as exc:
        create_income_category(session, test_user.id, IncomeCategoryCreate(name="Child Cat", parent_id=9999))
    assert exc.value.status_code == 404


def test_update_income_category_parent(session: Session, test_user: User):
    cat1 = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Cat 1"))
    cat2 = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Cat 2"))
    session.commit()

    updated = update_income_category(session, test_user.id, cat2.id, IncomeCategoryUpdate(parent_id=cat1.id))
    session.commit()
    assert updated.parent_id == cat1.id


def test_update_income_category_circular_reference(session: Session, test_user: User):
    parent_cat = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Parent"))
    session.commit()
    child_cat = create_income_category(
        session, test_user.id, IncomeCategoryCreate(name="Child", parent_id=parent_cat.id)
    )
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_income_category(session, test_user.id, parent_cat.id, IncomeCategoryUpdate(parent_id=child_cat.id))
    assert exc.value.status_code == 400
    assert "circular reference" in exc.value.detail


def test_delete_income_category_with_subcategories(session: Session, test_user: User):
    parent_cat = create_income_category(session, test_user.id, IncomeCategoryCreate(name="Parent to Delete"))
    session.commit()
    create_income_category(session, test_user.id, IncomeCategoryCreate(name="Child Node", parent_id=parent_cat.id))
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_income_category(session, test_user.id, parent_cat.id)
    assert exc.value.status_code == 400
    assert "subcategories" in exc.value.detail

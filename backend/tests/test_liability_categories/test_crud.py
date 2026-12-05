from datetime import UTC, datetime

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.liability_categories import (
    create_liability_category,
    delete_liability_category,
    get_liability_categories,
    get_liability_category,
    update_liability_category,
)
from backend.app.models import Liability, User
from backend.app.schemas import LiabilityCategoryCreate, LiabilityCategoryUpdate


def test_create_liability_category_crud(session: Session, test_user: User):
    cat_in = LiabilityCategoryCreate(name="Hire Purchase", note="Electronic devices")
    cat = create_liability_category(session, test_user.id, cat_in)
    session.commit()
    session.refresh(cat)

    assert cat.name == "Hire Purchase"
    assert cat.user_id == test_user.id


def test_create_duplicate_liability_category_crud(session: Session, test_user: User):
    cat_in = LiabilityCategoryCreate(name="Hire Purchase")
    create_liability_category(session, test_user.id, cat_in)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        create_liability_category(session, test_user.id, cat_in)
    assert exc.value.status_code == 400


def test_get_liability_category_crud(session: Session, test_user: User):
    cat = create_liability_category(session, test_user.id, LiabilityCategoryCreate(name="Get Me"))
    session.commit()

    fetched = get_liability_category(session, test_user.id, cat.id)
    assert fetched.id == cat.id


def test_get_liability_categories_crud(session: Session, test_user: User):
    create_liability_category(session, test_user.id, LiabilityCategoryCreate(name="Cat 1"))
    create_liability_category(session, test_user.id, LiabilityCategoryCreate(name="Cat 2"))
    session.commit()

    cats = get_liability_categories(session, test_user.id)
    assert len(cats) >= 2


def test_update_liability_category_crud(session: Session, test_user: User):
    cat = create_liability_category(session, test_user.id, LiabilityCategoryCreate(name="Old Name"))
    session.commit()

    updated = update_liability_category(session, test_user.id, cat.id, LiabilityCategoryUpdate(name="New Name"))
    session.commit()
    assert updated.name == "New Name"


def test_update_liability_category_duplicate_crud(session: Session, test_user: User):
    create_liability_category(session, test_user.id, LiabilityCategoryCreate(name="Cat 1"))
    cat2 = create_liability_category(session, test_user.id, LiabilityCategoryCreate(name="Cat 2"))
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_liability_category(session, test_user.id, cat2.id, LiabilityCategoryUpdate(name="Cat 1"))
    assert exc.value.status_code == 400


def test_delete_liability_category_crud(session: Session, test_user: User):
    cat = create_liability_category(session, test_user.id, LiabilityCategoryCreate(name="Delete Me"))
    session.commit()

    delete_liability_category(session, test_user.id, cat.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_liability_category(session, test_user.id, cat.id)
    assert exc.value.status_code == 404


def test_delete_liability_category_with_liabilities_crud(session: Session, test_user: User):
    cat = create_liability_category(session, test_user.id, LiabilityCategoryCreate(name="Has Liabilities"))
    session.commit()

    liability = Liability(
        user_id=test_user.id,
        liability_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        name="Macbook HP",
        principal_amount=5000,
        liability_date=datetime.now(UTC),
    )
    session.add(liability)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_liability_category(session, test_user.id, cat.id)
    assert exc.value.status_code == 400
    assert "associated liabilities" in exc.value.detail

from datetime import UTC, datetime
from decimal import Decimal

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.liabilities import (
    create_liability,
    delete_liability,
    get_liabilities,
    get_liability,
    update_liability,
)
from backend.app.models import Currency, LiabilityCategory, Product, ProductCategory, User
from backend.app.schemas import LiabilityCreate, LiabilityUpdate


@pytest.fixture
def test_setup(session: Session, test_user: User):
    cat = LiabilityCategory(user_id=test_user.id, name="Liability Cat")
    session.add(cat)

    prod_cat = ProductCategory(user_id=test_user.id, name="Liability Prod Cat")
    session.add(prod_cat)
    session.flush()

    product = Product(
        user_id=test_user.id,
        name="Liability Prod",
        product_category_id=prod_cat.id,
        package_size=Decimal("1"),
        unit="pcs",
        barcode=None,
    )
    session.add(product)

    currency = Currency(user_id=test_user.id, name="USD", iso_code="USD", is_custom=False, exchange_rate=Decimal("1.0"))
    session.add(currency)

    session.commit()
    return cat, product, currency


def test_create_liability_crud(session: Session, test_user: User, test_setup):
    cat, product, currency = test_setup

    liability_in = LiabilityCreate(
        liability_category_id=cat.id,
        transaction_currency_id=currency.id,
        product_id=product.id,
        name="Loan",
        principal_amount=Decimal("1000.00"),
        liability_date=datetime.now(UTC),
        note="A test loan",
    )
    liability = create_liability(session, test_user.id, liability_in)
    session.commit()
    session.refresh(liability)

    assert liability.name == "Loan"
    assert liability.principal_amount == Decimal("1000.00")
    assert liability.liability_category_id == cat.id


def test_get_liability_crud(session: Session, test_user: User, test_setup):
    cat, product, currency = test_setup

    liability_in = LiabilityCreate(
        liability_category_id=cat.id,
        transaction_currency_id=currency.id,
        name="Loan 2",
        principal_amount=Decimal("2000.00"),
        liability_date=datetime.now(UTC),
    )
    liability = create_liability(session, test_user.id, liability_in)
    session.commit()

    fetched = get_liability(session, test_user.id, liability.id)
    assert fetched.id == liability.id
    assert fetched.name == "Loan 2"


def test_get_liabilities_crud(session: Session, test_user: User, test_setup):
    cat, product, currency = test_setup

    liability_in1 = LiabilityCreate(
        liability_category_id=cat.id,
        transaction_currency_id=currency.id,
        name="Loan 3",
        principal_amount=Decimal("3000.00"),
        liability_date=datetime.now(UTC),
    )
    create_liability(session, test_user.id, liability_in1)

    liability_in2 = LiabilityCreate(
        liability_category_id=cat.id,
        transaction_currency_id=currency.id,
        name="Loan 4",
        principal_amount=Decimal("4000.00"),
        liability_date=datetime.now(UTC),
    )
    create_liability(session, test_user.id, liability_in2)
    session.commit()

    liabilities = get_liabilities(session, test_user.id)
    assert len(liabilities) >= 2


def test_update_liability_crud(session: Session, test_user: User, test_setup):
    cat, product, currency = test_setup

    liability_in = LiabilityCreate(
        liability_category_id=cat.id,
        transaction_currency_id=currency.id,
        name="Loan 5",
        principal_amount=Decimal("5000.00"),
        liability_date=datetime.now(UTC),
    )
    liability = create_liability(session, test_user.id, liability_in)
    session.commit()

    updated = update_liability(
        session, test_user.id, liability.id, LiabilityUpdate(name="Updated Loan 5", principal_amount=Decimal("5500.00"))
    )
    session.commit()

    assert updated.name == "Updated Loan 5"
    assert updated.principal_amount == Decimal("5500.00")


def test_update_liability_validation_crud(session: Session, test_user: User, test_setup):
    cat, product, currency = test_setup

    liability_in = LiabilityCreate(
        liability_category_id=cat.id,
        transaction_currency_id=currency.id,
        name="Loan 6",
        principal_amount=Decimal("6000.00"),
        liability_date=datetime.now(UTC),
    )
    liability = create_liability(session, test_user.id, liability_in)
    session.commit()

    # Test invalid category
    with pytest.raises(HTTPException) as exc:
        update_liability(session, test_user.id, liability.id, LiabilityUpdate(liability_category_id=999))
    assert exc.value.status_code == 400

    # Test invalid currency
    with pytest.raises(HTTPException) as exc:
        update_liability(session, test_user.id, liability.id, LiabilityUpdate(transaction_currency_id=999))
    assert exc.value.status_code == 400


def test_delete_liability_crud(session: Session, test_user: User, test_setup):
    cat, product, currency = test_setup

    liability_in = LiabilityCreate(
        liability_category_id=cat.id,
        transaction_currency_id=currency.id,
        name="Loan Delete",
        principal_amount=Decimal("100.00"),
        liability_date=datetime.now(UTC),
    )
    liability = create_liability(session, test_user.id, liability_in)
    session.commit()

    delete_liability(session, test_user.id, liability.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_liability(session, test_user.id, liability.id)
    assert exc.value.status_code == 404

import pytest
from sqlmodel import Session, select
from decimal import Decimal, ROUND_HALF_UP
from fastapi import HTTPException
from backend.app.models import User, Currency
from backend.app.crud.users import (
    create_user,
    update_user,
    get_user_by_login,
    get_user_by_id
)
from backend.app.schemas.user import UserCreate, UserUpdate


@pytest.mark.parametrize("login, password, valid", [
    ("validuser", "strongpass123", True),
    ("VALIDUSER", "strongpass123", True),
    ("a" * 50, "longpassword", True),  # Max length
])
def test_create_user(session: Session, login: str, password: str, valid: bool):
    user_data = UserCreate(login=login, password=password)

    if valid:
        user = create_user(session, user_data)
        assert user.login == login.lower()
        assert user.password_hash != password  # Verify hashing

        # Verify default currency creation
        currency = session.exec(
            select(Currency).where(Currency.user_id == user.id)
        ).first()
        assert currency.iso_code == "PLN"
        assert user.base_currency_id == currency.id
    else:
        with pytest.raises(HTTPException) as exc:
            create_user(session, user_data)
        assert exc.value.status_code == 400


def test_create_duplicate_user(session: Session):
    user_data = UserCreate(login="duplicate", password="password")
    create_user(session, user_data)

    with pytest.raises(HTTPException) as exc:
        create_user(session, user_data)
    assert exc.value.status_code == 400
    assert "already registered" in exc.value.detail


@pytest.mark.parametrize("update_data,valid", [
    ({"login": "NeWlOgIn"}, True),
    ({"password": "newpassword123"}, True),
])
def test_update_user(session: Session, test_user: User, update_data: dict, valid: bool):
    if valid:
        updated_user = update_user(session, UserUpdate(**update_data), test_user)
        for key, value in update_data.items():
            if key == "password":
                assert updated_user.password_hash != value
            else:
                assert getattr(updated_user, key) == value.lower()
    else:
        with pytest.raises(HTTPException) as exc:
            update_user(session, UserUpdate(**update_data), test_user)
        assert exc.value.status_code == 400


def test_update_user_duplicate_login(session: Session, test_user: User):
    # Create a second user
    second_user_data = UserCreate(login="seconduser", password="password123")
    create_user(session, second_user_data)

    # Attempt to update the first user's login to the second user's login
    update_data = UserUpdate(login="seconduser")

    with pytest.raises(HTTPException) as exc:
        update_user(session, update_data, test_user)

    assert exc.value.status_code == 400
    assert "already registered" in exc.value.detail


def test_update_base_currency(session: Session, test_user: User):
    # Create new valid currency

    eur_rate_to_old_base = Decimal("4.5")
    new_currency = Currency(
        name="Euro",
        iso_code="EUR",
        exchange_rate=eur_rate_to_old_base,
        user_id=test_user.id,
        is_custom=False
    )
    session.add(new_currency)
    session.flush()

    # Test valid base currency update
    update_data = UserUpdate(base_currency_id=new_currency.id)
    updated_user = update_user(session, update_data, test_user)
    session.commit()
    assert updated_user.base_currency_id == new_currency.id

    # Verify exchange rates were recalculated
    currencies = session.exec(select(Currency)).all()
    for currency in currencies:
        if currency.id == new_currency.id:
            assert currency.exchange_rate == Decimal("1.0")
        else:
            assert currency.exchange_rate == (Decimal("1.0") / eur_rate_to_old_base).quantize(
                Decimal("0.00000000"),
                rounding=ROUND_HALF_UP
            )


def test_update_to_invalid_base_currency(session: Session, test_user: User):
    # Create custom currency
    custom_currency = Currency(
        name="Custom",
        iso_code="CST",
        exchange_rate=Decimal("1.0"),
        user_id=test_user.id,
        is_custom=True
    )
    session.add(custom_currency)
    session.commit()

    # Test invalid custom currency update
    update_data = UserUpdate(base_currency_id=custom_currency.id)
    with pytest.raises(HTTPException) as exc:
        update_user(session, update_data, test_user)
    assert exc.value.status_code == 404
    assert "Custom currency" in exc.value.detail


def test_get_user_functions(session: Session, test_user: User):
    # Test get by login
    user_by_login = get_user_by_login(session, test_user.login)
    assert user_by_login.id == test_user.id

    # Test get by ID
    user_by_id = get_user_by_id(session, test_user.id)
    assert user_by_id.login == test_user.login

    # Test non-existent user
    assert get_user_by_login(session, "nonexistent") is None
    assert get_user_by_id(session, 9999) is None


def test_password_hashing(session: Session):
    user_data = UserCreate(login="hash_test", password="original")
    user = create_user(session, user_data)
    user_old_hash = user.password_hash
    session.flush()

    # Verify hash changes when password updates
    update_data = UserUpdate(password="newpassword")
    updated_user = update_user(session, update_data, user)
    assert updated_user.password_hash != user_old_hash
    assert updated_user.password_hash != "newpassword"


def test_user_relationships(session: Session, test_user: User):
    # Verify currency relationship
    currency = session.exec(
        select(Currency).where(Currency.user_id == test_user.id)
    ).first()
    assert currency.user == test_user
    assert test_user.currencies != []

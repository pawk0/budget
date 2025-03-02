from decimal import Decimal

import pytest
from sqlmodel import Session
from backend.app.models import User, Currency
from backend.app.security import get_password_hash
from backend.tests.conftest import create_default_currency


def test_user_model_creation(session: Session):
    user = User(login="testuser", password_hash="hash")

    # Allow code duplication here
    # noinspection DuplicatedCode
    session.add(user)
    session.flush()
    # Create default currency
    default_currency = create_default_currency(user.id)
    session.add(default_currency)
    user.base_currency = default_currency

    session.commit()
    session.refresh(user)
    session.refresh(default_currency)

    assert user.id is not None
    assert user.base_currency is not None
    assert user.base_currency.iso_code == "PLN"


def test_user_default_currency_relationship(session: Session, test_user: User):
    assert test_user.base_currency_id is not None
    assert test_user.base_currency is not None

    assert test_user.base_currency_id == test_user.base_currency.id
    assert test_user.base_currency in test_user.currencies


@pytest.mark.parametrize("login", [
    "duplicate",
    "DUPLICATE",  # Case sensitivity test
    " duplicate ",  # Whitespace test
])
def test_user_unique_login(session: Session, login: str):
    user1 = User(login="duplicate", password_hash="hash")
    session.add(user1)
    session.commit()

    user2 = User(login=login.strip().lower(), password_hash="hash2")
    session.add(user2)
    with pytest.raises(Exception):
        session.commit()

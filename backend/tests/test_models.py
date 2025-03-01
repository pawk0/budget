from sqlmodel import Session
import pytest
from backend.app.models import Shop, User


def test_shop_model(session: Session, test_user: User):
    shop = Shop(name="Test Shop", user_id=test_user.id)
    session.add(shop)
    session.commit()
    session.refresh(shop)

    assert shop.name == "Test Shop"
    assert shop.user_id == test_user.id
    assert shop.id is not None


def test_shop_unique_constraint(session: Session, test_user: User):
    shop1 = Shop(name="Duplicate", user_id=test_user.id)
    session.add(shop1)
    session.commit()

    shop2 = Shop(name="Duplicate", user_id=test_user.id)
    session.add(shop2)
    with pytest.raises(Exception):
        session.commit()

from sqlmodel import Session, select
import pytest
from backend.app.models import Shop, User


@pytest.mark.parametrize("name, note, valid", [
    # Valid cases
    ("Test Shop", "Shop", True),
    ("Shop with empty note", "", True),
    ("Shop with no note", None, True),
])
def test_shop_model(session: Session, test_user: User, name, note, valid):
    shop = Shop(name=name, user_id=test_user.id)
    if note is not None:
        shop.note = note

    session.add(shop)

    if valid:
        session.commit()
        session.refresh(shop)

        assert shop.id is not None
        assert shop.name == name
        assert shop.user_id == test_user.id
        assert shop.note is not None
        if note is None: assert shop.note == ""
    else:
        with pytest.raises(Exception):
            session.commit()


def test_shop_unique_constraint(session: Session, test_user: User):
    shop1 = Shop(name="Duplicate", user_id=test_user.id)
    session.add(shop1)
    session.commit()

    shop2 = Shop(name="Duplicate", user_id=test_user.id)
    session.add(shop2)
    with pytest.raises(Exception):
        session.commit()


def test_shop_model_with_different_users(session: Session):
    # Create two test users
    user1 = User(login="user1", password_hash="hash1")
    user2 = User(login="user2", password_hash="hash2")
    session.add_all([user1, user2])
    session.commit()

    # Same shop name for different users should work
    shop1 = Shop(name="CommonShop", user_id=user1.id)
    shop2 = Shop(name="CommonShop", user_id=user2.id)

    session.add_all([shop1, shop2])
    session.commit()

    session.refresh(shop1)
    session.refresh(shop2)

    assert shop1.id != shop2.id
    assert len(session.exec(select(Shop)).all()) == 2

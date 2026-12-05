from sqlalchemy.orm import Session

from backend.app.crud.auth import authenticate_user
from backend.app.models import User
from backend.tests.conftest import TEST_USER_LOGIN, TEST_USER_PASSWORD


def test_authenticate_user_success(session: Session, test_user: User):
    assert authenticate_user(session, TEST_USER_LOGIN, TEST_USER_PASSWORD) == test_user


def test_authenticate_user_invalid_password(session: Session, test_user: User):
    assert authenticate_user(session, TEST_USER_LOGIN, "wrongpass") is None


def test_authenticate_user_not_found(session: Session):
    assert authenticate_user(session, "nonexistent", "pass") is None

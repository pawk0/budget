from datetime import UTC

import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.exceptions import InvalidInputError
from backend.app.models import User
from backend.app.utils import transactional_session, utcnow


def test_utcnow():
    now = utcnow()
    assert now.tzinfo == UTC


def test_transactional_session_success(session: Session):
    with transactional_session(session):
        user = User(login="trans_user", password_hash="hash")
        session.add(user)

    # Should be committed
    from sqlalchemy import select

    db_user = session.scalars(select(User).where(User.login == "trans_user")).first()
    assert db_user is not None


def test_transactional_session_app_error(session: Session):
    with pytest.raises(InvalidInputError):
        with transactional_session(session):
            user = User(login="fail_user", password_hash="hash")
            session.add(user)
            raise InvalidInputError("Fail")

    # Should be rolled back
    from sqlalchemy import select

    db_user = session.scalars(select(User).where(User.login == "fail_user")).first()
    assert db_user is None


def test_transactional_session_generic_exception(session: Session):
    with pytest.raises(HTTPException):
        with transactional_session(session):
            user = User(login="fail_user_2", password_hash="hash")
            session.add(user)
            raise ValueError("Generic Fail")

    # Should be rolled back
    from sqlalchemy import select

    db_user = session.scalars(select(User).where(User.login == "fail_user_2")).first()
    assert db_user is None


def test_transactional_session_wraps_exception(session: Session):
    # This test is expected to FAIL before the fix
    with pytest.raises(HTTPException) as excinfo:
        with transactional_session(session, error_message="Custom error"):
            raise ValueError("Secret database details")

    assert excinfo.value.status_code == 500
    assert excinfo.value.detail == "Custom error"

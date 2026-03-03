import pytest
from fastapi import HTTPException
from sqlmodel import Session

from backend.app.models import User
from backend.app.utils import utcnow, transactional_session


def test_utcnow():
    from datetime import timezone
    now = utcnow()
    assert now.tzinfo == timezone.utc

def test_transactional_session_success(session: Session):
    with transactional_session(session):
        user = User(login="trans_user", password_hash="hash")
        session.add(user)

    # Should be committed
    from sqlmodel import select
    db_user = session.exec(select(User).where(User.login == "trans_user")).first()
    assert db_user is not None

def test_transactional_session_http_exception(session: Session):
    with pytest.raises(HTTPException):
        with transactional_session(session):
            user = User(login="fail_user", password_hash="hash")
            session.add(user)
            raise HTTPException(status_code=400, detail="Fail")

    # Should be rolled back
    from sqlmodel import select
    db_user = session.exec(select(User).where(User.login == "fail_user")).first()
    assert db_user is None

def test_transactional_session_generic_exception(session: Session):
    with pytest.raises(ValueError):
        with transactional_session(session):
            user = User(login="fail_user_2", password_hash="hash")
            session.add(user)
            raise ValueError("Generic Fail")

    # Should be rolled back
    from sqlmodel import select
    db_user = session.exec(select(User).where(User.login == "fail_user_2")).first()
    assert db_user is None

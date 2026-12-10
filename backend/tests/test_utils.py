from datetime import UTC

import pytest
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models.user import User
from backend.app.utils import commit, commit_and_refresh, utcnow


def test_utcnow():
    now = utcnow()
    assert now.tzinfo == UTC


def test_commit_persists_changes(session: Session):
    session.add(User(login="commit_user", password_hash="hash"))
    commit(session)

    session.expunge_all()
    assert session.scalars(select(User).where(User.login == "commit_user")).first() is not None


def test_commit_and_refresh_returns_reloaded_object(session: Session):
    user = User(login="refresh_user", password_hash="hash")
    session.add(user)

    result = commit_and_refresh(session, user)

    assert result is user
    assert user.id is not None
    assert "login" in user.__dict__  # loaded again, not left expired by the commit


def test_commit_failure_rolls_back_and_hides_details(session: Session, test_user: User):
    session.add(User(login="rolled_back", password_hash="hash"))
    session.add(User(login=test_user.login, password_hash="hash"))  # violates the unique login constraint

    with pytest.raises(HTTPException) as excinfo:
        commit(session)

    assert excinfo.value.status_code == 500
    assert excinfo.value.detail == "Failed to save changes"
    assert session.scalars(select(User).where(User.login == "rolled_back")).first() is None

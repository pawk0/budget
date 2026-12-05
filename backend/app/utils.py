import logging
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session


def utcnow():
    return datetime.now(UTC)


logger = logging.getLogger("uvicorn.error")


def commit(session: Session) -> None:
    """Commit the request's changes. A failure is logged and returned as a 500 without database details.

    Nothing needs rolling back when an endpoint raises before committing: the request's session is closed, and its
    uncommitted changes discarded, when the request ends.
    """
    try:
        session.commit()
    except Exception as exc:
        session.rollback()
        logger.error("Commit failed: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to save changes") from exc


def commit_and_refresh[T](session: Session, obj: T) -> T:
    """Commit, then reload `obj` from the database so the response reflects what was stored."""
    commit(session)
    session.refresh(obj)
    return obj

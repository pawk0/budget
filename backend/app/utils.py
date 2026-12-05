import logging
from contextlib import contextmanager
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from .exceptions import AppError


def utcnow():
    return datetime.now(UTC)


logger = logging.getLogger("uvicorn.error")


@contextmanager
def transactional_session(session: Session, error_message: str = "Operation failed"):
    try:
        yield
        session.commit()
    except AppError:
        session.rollback()
        raise
    except Exception as ee:
        session.rollback()
        logger.error(f"Transaction failed: {ee}", exc_info=True)
        raise HTTPException(status_code=500, detail=error_message) from ee

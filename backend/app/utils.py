from contextlib import contextmanager
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlmodel import Session
from logging import getLogger, ERROR


def utcnow(): return datetime.now(timezone.utc)


# @contextmanager
# def transactional_session(session: Session, error_message: str = "Operation failed"):
#     try:
#         yield
#         session.commit()
#     except HTTPException:
#         session.rollback()
#         raise
#     except Exception as ee:
#         session.rollback()
#         logger = getLogger('uvicorn.error')
#         logger.setLevel(ERROR)
#         logger.debug(f'{ee}')
#         raise HTTPException(status_code=500, detail=error_message) from ee

@contextmanager
def transactional_session(session: Session, error_message: str = "Operation failed"):
    try:
        yield
        session.commit()
    except HTTPException:
        session.rollback()
        raise
    except Exception as ee:
        session.rollback()
        raise

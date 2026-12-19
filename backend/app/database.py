import sqlite3
from collections.abc import Generator
from typing import cast

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.engine.interfaces import DBAPIConnection
from sqlalchemy.orm import Session
from sqlalchemy.pool import ConnectionPoolEntry

from .config import DATABASE_URL
from .models.base import Base


def configure_sqlite(engine: Engine) -> None:
    """Set up each new SQLite connection of `engine` as other databases behave.

    SQLite leaves foreign key enforcement off unless each connection turns it on, and its own `lower()` lowers only
    ASCII letters, so that a case-insensitive search for "żab" would miss "Żabka": Python's `str.lower` takes its place.
    """

    @event.listens_for(engine, "connect")
    def set_up_connection(dbapi_connection: DBAPIConnection, _connection_record: ConnectionPoolEntry) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
        cast(sqlite3.Connection, dbapi_connection).create_function("lower", 1, _lower, deterministic=True)


def _lower(text: str | None) -> str | None:
    return None if text is None else text.lower()


_is_sqlite = DATABASE_URL.startswith("sqlite")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if _is_sqlite else {},  # SQLite connections are used across threads
    echo=False,  # Set to True to see SQL queries
)

if _is_sqlite:
    configure_sqlite(engine)


def create_db_and_tables() -> None:
    """Create database and tables."""
    Base.metadata.create_all(engine)


def get_session() -> Generator[Session]:
    """Dependency for database sessions."""
    with Session(engine) as session:
        yield session

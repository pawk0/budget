from collections.abc import Generator

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.engine.interfaces import DBAPIConnection
from sqlalchemy.orm import Session
from sqlalchemy.pool import ConnectionPoolEntry

from .config import DATABASE_URL
from .models.base import Base


def enable_sqlite_foreign_keys(engine: Engine) -> None:
    """SQLite leaves foreign key enforcement off unless each connection turns it on."""

    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection: DBAPIConnection, _connection_record: ConnectionPoolEntry) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


_is_sqlite = DATABASE_URL.startswith("sqlite")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if _is_sqlite else {},  # SQLite connections are used across threads
    echo=False,  # Set to True to see SQL queries
)

if _is_sqlite:
    enable_sqlite_foreign_keys(engine)


def create_db_and_tables() -> None:
    """Create database and tables."""
    Base.metadata.create_all(engine)


def get_session() -> Generator[Session]:
    """Dependency for database sessions."""
    with Session(engine) as session:
        yield session

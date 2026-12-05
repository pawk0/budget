from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from .models import Base

SQLITE_DATABASE_URL = "sqlite:///./budget.db"

# Create SQLite engine
engine = create_engine(
    SQLITE_DATABASE_URL,
    connect_args={"check_same_thread": False},  # Needed for SQLite
    echo=False,  # Set to True to see SQL queries
)


@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def create_db_and_tables() -> None:
    """Create database and tables."""
    Base.metadata.create_all(engine)


def get_session() -> Generator[Session]:
    """Dependency for database sessions."""
    with Session(engine) as session:
        yield session

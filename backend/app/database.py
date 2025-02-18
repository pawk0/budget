from fastapi import Depends
from sqlmodel import SQLModel, Session, create_engine, text
from typing import Generator, Annotated

SQLITE_DATABASE_URL = "sqlite:///./budget.db"

# Create SQLite engine
engine = create_engine(
    SQLITE_DATABASE_URL,
    connect_args={"check_same_thread": False},  # Needed for SQLite
    echo=False  # Set to True to see SQL queries
)


def create_db_and_tables() -> None:
    """Create database and tables."""
    SQLModel.metadata.create_all(engine)
    with engine.connect() as connection:
        connection.execute(text("PRAGMA foreign_keys=ON"))  # for SQLite only


def get_session() -> Generator[Session, None, None]:
    """Dependency for database sessions."""
    with Session(engine) as session:
        yield session


SessionDep = Annotated[Session, Depends(get_session)]

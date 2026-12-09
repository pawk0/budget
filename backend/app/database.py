from collections.abc import Generator

from sqlalchemy import Engine, create_engine, event, exists, select
from sqlalchemy.orm import Session

from .config import DATABASE_URL
from .models import Base, Currency, ExchangeRate, RateSource, User


def enable_sqlite_foreign_keys(engine: Engine) -> None:
    """SQLite leaves foreign key enforcement off unless each connection turns it on."""

    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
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


def backfill_exchange_rate_history(session: Session) -> None:
    """Give every currency with no rate history in its owner's base currency one rate: its current one.

    For databases made before rate history existed. The rate is dated the day it was last set. A transaction is
    converted at the rate of its day, or the first rate if it is older, so amounts recorded so far keep today's
    values from here on instead of following later rate changes. Does nothing once every currency has a history.
    """
    has_history = exists().where(
        ExchangeRate.currency_id == Currency.id, ExchangeRate.quote_currency_id == User.base_currency_id
    )
    statement = (
        select(Currency, User.base_currency_id)
        .join(User, User.id == Currency.user_id)
        .where(User.base_currency_id.is_not(None), Currency.id != User.base_currency_id, ~has_history)
    )
    for currency, base_currency_id in session.execute(statement):
        session.add(
            ExchangeRate(
                user_id=currency.user_id,
                currency_id=currency.id,
                quote_currency_id=base_currency_id,
                rate_date=currency.updated_at.date(),
                rate=currency.exchange_rate,
                source=RateSource.INITIAL,
            )
        )
    session.commit()


def create_db_and_tables() -> None:
    """Create database and tables, and fill in data that a newer version of the app expects."""
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        backfill_exchange_rate_history(session)


def get_session() -> Generator[Session]:
    """Dependency for database sessions."""
    with Session(engine) as session:
        yield session

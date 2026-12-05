from datetime import timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from backend.app.database import get_session as get_prod_session
from backend.app.main import app
from backend.app.models import Currency, User
from backend.app.security import create_access_token, get_password_hash

# Configurable test credentials
TEST_USER_LOGIN = "testuser"
TEST_USER_PASSWORD = "testpass123"


def create_default_currency(user_id: int) -> Currency:
    return Currency(
        name="Polski Złoty",
        iso_code="PLN",
        exchange_rate=Decimal("1.0"),
        user_id=user_id,
        is_custom=False,
    )


@pytest.fixture(name="session")
def session_fixture():
    # Create new isolated in-memory database for each test
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    from sqlalchemy import event
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    # Create fresh tables for each test
    SQLModel.metadata.create_all(engine)

    with Session(engine) as session:
        yield session  # Test runs with this session

    # Cleanup after test completes
    # Disable foreign keys before dropping tables to prevent IntegrityError with self-referential relationships
    with engine.connect() as conn:
        conn.execute(text("PRAGMA foreign_keys=OFF"))
    SQLModel.metadata.drop_all(engine)  # Drop all tables
    engine.dispose()  # Explicitly dispose the engine


@pytest.fixture(name="client")
def client_fixture(session: Session, test_user: User):
    def get_session_override():
        return session

    # Dependency overrides
    app.dependency_overrides[get_prod_session] = get_session_override

    client = TestClient(app)

    # Create long-lived access token for tests
    access_token = create_access_token(
        data={"sub": test_user.login},
        expires_delta=timedelta(hours=1)
    )
    client.headers = {
        "Authorization": f"Bearer {access_token}"
    }
    yield client
    app.dependency_overrides.clear()


@pytest.fixture
def test_user(session: Session):
    # Always create new user since we have fresh DB per test
    user = User(
        login=TEST_USER_LOGIN,
        password_hash=get_password_hash(TEST_USER_PASSWORD)
    )
    session.add(user)
    session.flush()
    # Create default currency
    default_currency = create_default_currency(user.id)
    session.add(default_currency)
    user.base_currency = default_currency

    session.commit()
    session.refresh(user)
    session.refresh(default_currency)

    return user


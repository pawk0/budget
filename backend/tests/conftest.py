from decimal import Decimal

import pytest
from datetime import timedelta
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlmodel import SQLModel, create_engine, Session
from sqlmodel.pool import StaticPool

from backend.app.main import app
from backend.app.database import get_session as get_prod_session
from backend.app.models import User, Currency
from backend.app.security import get_password_hash, create_access_token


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

    # Create fresh tables for each test
    SQLModel.metadata.create_all(engine)

    with engine.connect() as connection:
        connection.execute(text("PRAGMA foreign_keys=ON"))

    with Session(engine) as session:
        yield session  # Test runs with this session

    # Cleanup after test completes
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
def test_user_factory(session: Session):
    def create_user():
        user = User(
            login="testuser",
            password_hash="testpass123",
        )
        session.add(user)
        session.flush()
        # Create default currency
        default_currency = create_default_currency(user.id)
        session.add(default_currency)
        user.base_currency = default_currency

        session.commit()

        return user

    return create_user


@pytest.fixture
def test_user(session: Session, test_user_factory):
    return test_user_factory()

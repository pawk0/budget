import pytest
from datetime import timedelta
from fastapi.testclient import TestClient
from sqlmodel import SQLModel, create_engine, Session, select
from sqlmodel.pool import StaticPool

from backend.app.main import app
from backend.app.database import get_session as get_prod_session
from backend.app.models import User
from backend.app.security import get_password_hash, create_access_token

# Configurable test credentials
TEST_USER_LOGIN = "testuser"
TEST_USER_PASSWORD = "testpass123"


# Test database setup
@pytest.fixture(name="session")
def session_fixture():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        yield session

    # Drop tables after the test to clear state
    SQLModel.metadata.drop_all(engine)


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
    # Check for existing test user
    existing_user = session.exec(
        select(User).where(User.login == TEST_USER_LOGIN)
    ).first()

    if existing_user:
        return existing_user

    # Create new test user with hashed password
    user = User(
        login=TEST_USER_LOGIN,
        password_hash=get_password_hash(TEST_USER_PASSWORD)
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user

import pytest
from fastapi.testclient import TestClient
from sqlmodel import SQLModel, create_engine, Session
from sqlmodel.pool import StaticPool

from backend.app.main import app
from backend.app.database import get_session as get_prod_session
from backend.app.security import get_password_hash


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


@pytest.fixture(name="client")
def client_fixture(session: Session):
    def get_session_override():
        return session

    # Dependency overrides
    app.dependency_overrides[get_prod_session] = get_session_override

    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


# Test user fixture
@pytest.fixture
def test_user(session: Session):
    from backend.app.models import User
    user = User(login="testuser", password_hash=get_password_hash("dummyhash"))
    session.add(user)
    session.commit()
    session.refresh(user)
    return user
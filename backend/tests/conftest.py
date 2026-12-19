from datetime import datetime
from decimal import Decimal
from functools import partial
from itertools import count

import bcrypt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, StaticPool, create_engine
from sqlalchemy.orm import Session

from backend.app.crud.auth import create_login_session
from backend.app.crud.users import build_default_currency
from backend.app.database import configure_sqlite
from backend.app.database import get_session as get_prod_session
from backend.app.enums import AccountKind
from backend.app.main import app
from backend.app.models.bank_account import AccountGroup, BankAccount
from backend.app.models.base import Base
from backend.app.models.currency import Currency
from backend.app.models.exchange_rate import ExchangeRate
from backend.app.models.expense import Expense, ExpenseItem, ExpensePaymentSplit
from backend.app.models.income import Income, IncomeCategory
from backend.app.models.liability import Liability, LiabilityCategory
from backend.app.models.product import Product, ProductCategory
from backend.app.models.shop import Shop
from backend.app.models.tag import Tag
from backend.app.models.transfer import Transfer
from backend.app.models.user import User
from backend.app.security import create_access_token, get_password_hash
from backend.app.utils import utcnow

# Configurable test credentials
TEST_USER_LOGIN = "testuser"
TEST_USER_PASSWORD = "testpass123"


@pytest.fixture(autouse=True, scope="session")
def fast_password_hashing():
    """bcrypt's default cost (12 rounds) takes about 0.3 s a hash. Tests use its minimum, 4."""
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(bcrypt, "gensalt", partial(bcrypt.gensalt, rounds=4))
        yield


@pytest.fixture
def engine():
    """A new in-memory database for each test. It is gone once its only connection closes."""
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    configure_sqlite(engine)
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def session(engine: Engine):
    """The test's own session, for setting up rows and checking what requests stored."""
    with Session(engine) as session:
        yield session


@pytest.fixture
def client(engine: Engine, session: Session, test_user: User):
    def get_session_override():
        # A new session per request, closed when the request ends, as in production: a change an endpoint does not
        # commit is rolled back, so the next request (or the test's own session) does not see it.
        with Session(engine) as request_session:
            yield request_session

    app.dependency_overrides[get_prod_session] = get_session_override
    client = TestClient(app)
    client.headers = auth_headers(session, test_user)
    yield client
    app.dependency_overrides.clear()


def make_user(session: Session, login: str, password_hash: str) -> User:
    """A user with the default base currency, as registration creates it, but none of the default categories it adds.

    Tests start from empty lists of categories; `test_users.py` checks the defaults through registration.
    """
    user = User(login=login, password_hash=password_hash)
    session.add(user)
    session.flush()
    user.base_currency = build_default_currency(user.id)
    session.add(user.base_currency)
    session.commit()
    session.refresh(user)
    return user


def add_currency(
    session: Session, user: User, iso_code: str, rate: str, name: str | None = None, is_custom: bool = False
) -> Currency:
    """A currency with its first rate in the user's base currency, as creating one through the API records it."""
    assert user.base_currency_id is not None
    currency = Currency(
        user_id=user.id,
        name=name or f"{iso_code} currency",
        iso_code=iso_code,
        exchange_rate=Decimal(rate),
        is_custom=is_custom,
    )
    session.add(currency)
    session.flush()
    session.add(
        ExchangeRate(
            user_id=user.id,
            currency_id=currency.id,
            quote_currency_id=user.base_currency_id,
            rate_date=utcnow().date(),
            rate=Decimal(rate),
        )
    )
    session.commit()
    return currency


def auth_headers(session: Session, user: User) -> dict[str, str]:
    """Headers signed in as `user`, with a login session of their own."""
    login_session, _ = create_login_session(session, user)
    session.commit()
    return {"Authorization": f"Bearer {create_access_token(user.id, login_session.id)}"}


def sign_in(login: str = TEST_USER_LOGIN, password: str = TEST_USER_PASSWORD) -> TestClient:
    """A new client, like a second browser, signed in through the API: it holds the access token and refresh cookie.

    Needs the `client` fixture, which points `app` at the test database.
    """
    browser = TestClient(app)
    response = browser.post("/api/auth/login", data={"username": login, "password": password})
    assert response.status_code == 200
    browser.headers["Authorization"] = f"Bearer {response.json()['access_token']}"
    return browser


@pytest.fixture(scope="session")
def test_password_hash() -> str:
    # bcrypt is deliberately slow; hashing once instead of per test saves a quarter second per test.
    return get_password_hash(TEST_USER_PASSWORD)


@pytest.fixture
def test_user(session: Session, test_password_hash: str):
    # Fresh DB per test, so the user is always new. Its real password hash lets the login tests sign in.
    return make_user(session, TEST_USER_LOGIN, test_password_hash)


@pytest.fixture
def other_user(session: Session) -> User:
    """A second user, for checking that one user cannot see or touch another's data. Never logs in."""
    return make_user(session, "otheruser", "not-a-real-hash")


@pytest.fixture
def other_client(client: TestClient, session: Session, other_user: User):  # noqa: ARG001
    """A client signed in as `other_user`, sharing the test database with `client`.

    Requests `client` for its dependency overrides, which point `app` at the test database.
    """
    other = TestClient(app)
    other.headers = auth_headers(session, other_user)
    return other


class Factory:
    """Creates rows for one user straight in the database.

    Each row is committed: requests use their own sessions, and the one connection all sessions share (StaticPool) is
    rolled back whenever a request ends without committing, which would take uncommitted rows with it.

    Arguments left out get a fresh related row (or the user's base currency), so a test only names what it cares about.
    """

    def __init__(self, session: Session, user: User) -> None:
        self.session = session
        self.user = user
        self._names = count(1)

    def add[M](self, obj: M) -> M:
        self.session.add(obj)
        self.session.commit()
        return obj

    def _name(self, prefix: str) -> str:
        return f"{prefix} {next(self._names)}"

    def _currency_id(self, currency: Currency | None) -> int:
        if currency:
            return currency.id
        assert self.user.base_currency_id is not None
        return self.user.base_currency_id

    def currency(self, iso_code: str = "EUR", rate: str = "4", is_custom: bool = False) -> Currency:
        return add_currency(self.session, self.user, iso_code, rate, is_custom=is_custom)

    def group(self, name: str | None = None) -> AccountGroup:
        return self.add(AccountGroup(user_id=self.user.id, name=name or self._name("Group")))

    def account(
        self,
        name: str | None = None,
        currency: Currency | None = None,
        group: AccountGroup | None = None,
        kind: AccountKind = AccountKind.OWN,
    ) -> BankAccount:
        return self.add(
            BankAccount(
                user_id=self.user.id,
                bank_account_group_id=(group or self.group()).id,
                currency_id=self._currency_id(currency),
                name=name or self._name("Account"),
                kind=kind,
            )
        )

    def income_category(self, name: str | None = None, parent: IncomeCategory | None = None) -> IncomeCategory:
        return self.add(
            IncomeCategory(
                user_id=self.user.id,
                name=name or self._name("Income category"),
                parent_id=parent.id if parent else None,
            )
        )

    def income(
        self,
        account: BankAccount | None = None,
        category: IncomeCategory | None = None,
        currency: Currency | None = None,
        amount: str = "10.00",
        on: datetime | None = None,
    ) -> Income:
        return self.add(
            Income(
                user_id=self.user.id,
                bank_account_id=(account or self.account()).id,
                income_category_id=(category or self.income_category()).id,
                transaction_currency_id=self._currency_id(currency),
                amount_in_transaction_currency=Decimal(amount),
                amount_in_bank_account_currency=Decimal(amount),
                income_date=on or utcnow(),
            )
        )

    def transfer(
        self,
        source: BankAccount | None = None,
        destination: BankAccount | None = None,
        amount: str = "1.00",
        on: datetime | None = None,
    ) -> Transfer:
        return self.add(
            Transfer(
                user_id=self.user.id,
                from_account_id=(source or self.account()).id,
                to_account_id=(destination or self.account()).id,
                amount_in_source_currency=Decimal(amount),
                amount_in_destination_currency=Decimal(amount),
                transfer_date=on or utcnow(),
            )
        )

    def shop(self, name: str | None = None) -> Shop:
        return self.add(Shop(user_id=self.user.id, name=name or self._name("Shop")))

    def expense(
        self, shop: Shop | None = None, currency: Currency | None = None, on: datetime | None = None
    ) -> Expense:
        return self.add(
            Expense(
                user_id=self.user.id,
                shop_id=(shop or self.shop()).id,
                transaction_currency_id=self._currency_id(currency),
                expense_date=on or utcnow(),
            )
        )

    def expense_item(self, expense: Expense | None = None, product: Product | None = None) -> ExpenseItem:
        return self.add(
            ExpenseItem(
                user_id=self.user.id,
                expense_id=(expense or self.expense()).id,
                product_id=(product or self.product()).id,
                quantity=Decimal(1),
                unit_price=Decimal("1.00"),
            )
        )

    def payment_split(
        self, expense: Expense | None = None, account: BankAccount | None = None, amount: str = "1.00"
    ) -> ExpensePaymentSplit:
        return self.add(
            ExpensePaymentSplit(
                user_id=self.user.id,
                expense_id=(expense or self.expense()).id,
                bank_account_id=(account or self.account()).id,
                amount_in_transaction_currency=Decimal(amount),
                amount_in_bank_account_currency=Decimal(amount),
            )
        )

    def product_category(self, name: str | None = None, parent: ProductCategory | None = None) -> ProductCategory:
        return self.add(
            ProductCategory(
                user_id=self.user.id,
                name=name or self._name("Product category"),
                parent_id=parent.id if parent else None,
            )
        )

    def product(
        self, name: str | None = None, category: ProductCategory | None = None, barcode: str | None = None
    ) -> Product:
        return self.add(
            Product(
                user_id=self.user.id,
                name=name or self._name("Product"),
                barcode=barcode,
                product_category_id=(category or self.product_category()).id,
                package_size=Decimal(1),
                unit="pcs",
            )
        )

    def liability_category(self, name: str | None = None) -> LiabilityCategory:
        return self.add(LiabilityCategory(user_id=self.user.id, name=name or self._name("Liability category")))

    def loan_account(self, currency: Currency | None = None) -> BankAccount:
        return self.account(self._name("Loan"), currency=currency, kind=AccountKind.LOAN)

    def liability(
        self,
        account: BankAccount | None = None,
        category: LiabilityCategory | None = None,
        principal: str = "1000.00",
    ) -> Liability:
        return self.add(
            Liability(
                user_id=self.user.id,
                bank_account_id=(account or self.loan_account()).id,
                liability_category_id=(category or self.liability_category()).id,
                principal_amount=Decimal(principal),
            )
        )

    def tag(self, name: str | None = None) -> Tag:
        return self.add(Tag(user_id=self.user.id, name=name or self._name("Tag")))


@pytest.fixture
def make(session: Session, test_user: User) -> Factory:
    """Factory for rows owned by `test_user`."""
    return Factory(session, test_user)


@pytest.fixture
def make_other(session: Session, other_user: User) -> Factory:
    """Factory for rows owned by `other_user`."""
    return Factory(session, other_user)

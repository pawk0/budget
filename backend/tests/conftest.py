from datetime import timedelta
from decimal import Decimal
from itertools import count

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import StaticPool, create_engine, text
from sqlalchemy.orm import Session

from backend.app.crud.users import build_default_currency
from backend.app.database import enable_sqlite_foreign_keys
from backend.app.database import get_session as get_prod_session
from backend.app.main import app
from backend.app.models import (
    AccountGroup,
    BankAccount,
    Base,
    Currency,
    Expense,
    ExpenseItem,
    ExpensePaymentSplit,
    Income,
    IncomeCategory,
    Liability,
    LiabilityCategory,
    Product,
    ProductCategory,
    Shop,
    Tag,
    Transfer,
    User,
)
from backend.app.security import create_access_token, get_password_hash

# Configurable test credentials
TEST_USER_LOGIN = "testuser"
TEST_USER_PASSWORD = "testpass123"


@pytest.fixture(name="session")
def session_fixture():
    # Create new isolated in-memory database for each test
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

    enable_sqlite_foreign_keys(engine)

    # Create fresh tables for each test
    Base.metadata.create_all(engine)

    with Session(engine) as session:
        yield session  # Test runs with this session

    # Cleanup after test completes
    # Disable foreign keys before dropping tables to prevent IntegrityError with self-referential relationships
    with engine.connect() as conn:
        conn.execute(text("PRAGMA foreign_keys=OFF"))
    Base.metadata.drop_all(engine)  # Drop all tables
    engine.dispose()  # Explicitly dispose the engine


@pytest.fixture(name="client")
def client_fixture(session: Session, test_user: User):
    def get_session_override():
        return session

    # Dependency overrides
    app.dependency_overrides[get_prod_session] = get_session_override

    client = TestClient(app)

    client.headers = auth_headers(test_user)
    yield client
    app.dependency_overrides.clear()


def make_user(session: Session, login: str, password_hash: str) -> User:
    """A user with the default base currency, as registration creates it."""
    user = User(login=login, password_hash=password_hash)
    session.add(user)
    session.flush()
    user.base_currency = build_default_currency(user.id)
    session.add(user.base_currency)
    session.commit()
    session.refresh(user)
    return user


def auth_headers(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id, expires_delta=timedelta(hours=1))}"}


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
def other_client(client: TestClient, other_user: User):
    """A client signed in as `other_user`, sharing the test database with `client`."""
    other = TestClient(app)
    other.headers = auth_headers(other_user)
    return other


class Factory:
    """Creates rows for one user straight in the database, flushing so each gets an id.

    Arguments left out get a fresh related row (or the user's base currency), so a test only names what it cares about.
    """

    def __init__(self, session: Session, user: User) -> None:
        self.session = session
        self.user = user
        self._names = count(1)

    def add[M](self, obj: M) -> M:
        self.session.add(obj)
        self.session.flush()
        return obj

    def _name(self, prefix: str) -> str:
        return f"{prefix} {next(self._names)}"

    def _currency_id(self, currency: Currency | None) -> int:
        if currency:
            return currency.id
        assert self.user.base_currency_id is not None
        return self.user.base_currency_id

    def currency(self, iso_code: str = "EUR", rate: str = "4", is_custom: bool = False) -> Currency:
        return self.add(
            Currency(
                user_id=self.user.id,
                name=f"{iso_code} currency",
                iso_code=iso_code,
                exchange_rate=Decimal(rate),
                is_custom=is_custom,
            )
        )

    def group(self, name: str | None = None) -> AccountGroup:
        return self.add(AccountGroup(user_id=self.user.id, name=name or self._name("Group")))

    def account(
        self, name: str | None = None, currency: Currency | None = None, group: AccountGroup | None = None
    ) -> BankAccount:
        return self.add(
            BankAccount(
                user_id=self.user.id,
                bank_account_group_id=(group or self.group()).id,
                currency_id=self._currency_id(currency),
                name=name or self._name("Account"),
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
        liability: Liability | None = None,
    ) -> Income:
        return self.add(
            Income(
                user_id=self.user.id,
                bank_account_id=(account or self.account()).id,
                income_category_id=(category or self.income_category()).id,
                transaction_currency_id=self._currency_id(currency),
                amount_in_transaction_currency=Decimal(amount),
                amount_in_bank_account_currency=Decimal(amount),
                liability_id=liability.id if liability else None,
            )
        )

    def transfer(self, source: BankAccount | None = None, destination: BankAccount | None = None) -> Transfer:
        return self.add(
            Transfer(
                user_id=self.user.id,
                from_account_id=(source or self.account()).id,
                to_account_id=(destination or self.account()).id,
                amount_in_source_currency=Decimal("1.00"),
                amount_in_destination_currency=Decimal("1.00"),
            )
        )

    def shop(self, name: str | None = None) -> Shop:
        return self.add(Shop(user_id=self.user.id, name=name or self._name("Shop")))

    def expense(
        self, shop: Shop | None = None, currency: Currency | None = None, liability: Liability | None = None
    ) -> Expense:
        return self.add(
            Expense(
                user_id=self.user.id,
                shop_id=(shop or self.shop()).id,
                transaction_currency_id=self._currency_id(currency),
                liability_id=liability.id if liability else None,
            )
        )

    def expense_item(self, expense: Expense | None = None, product: Product | None = None) -> ExpenseItem:
        return self.add(
            ExpenseItem(
                user_id=self.user.id,
                expense_id=(expense or self.expense()).id,
                product_id=(product or self.product()).id,
                quantity=Decimal("1"),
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
                package_size=Decimal("1"),
                unit="pcs",
            )
        )

    def liability_category(self, name: str | None = None) -> LiabilityCategory:
        return self.add(LiabilityCategory(user_id=self.user.id, name=name or self._name("Liability category")))

    def liability(self, category: LiabilityCategory | None = None, principal: str = "1000.00") -> Liability:
        return self.add(
            Liability(
                user_id=self.user.id,
                liability_category_id=(category or self.liability_category()).id,
                transaction_currency_id=self.user.base_currency_id,
                name=self._name("Loan"),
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

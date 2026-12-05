"""Deleting (or re-coding) an object that other records still point at is refused.

One test per guard, each with exactly one kind of related row, so every EXISTS check is exercised on its own.
"""

from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from backend.app.crud.account_groups import delete_account_group
from backend.app.crud.bank_accounts import delete_bank_account
from backend.app.crud.currencies import delete_currency, update_currency
from backend.app.crud.income_categories import delete_income_category
from backend.app.crud.liability_categories import delete_liability_category
from backend.app.crud.product_categories import delete_product_category
from backend.app.crud.products import delete_product
from backend.app.crud.shops import delete_shop
from backend.app.exceptions import InvalidInputError
from backend.app.models import (
    AccountGroup,
    BankAccount,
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
    Transfer,
    User,
)
from backend.app.schemas import CurrencyUpdate


class Factory:
    """Creates one related object at a time for the test user, flushing so each gets an id."""

    def __init__(self, session: Session, user: User) -> None:
        self.session = session
        self.user = user

    def add(self, obj):
        self.session.add(obj)
        self.session.flush()
        return obj

    def currency(self, iso_code: str = "EUR") -> Currency:
        return self.add(Currency(user_id=self.user.id, name=iso_code, iso_code=iso_code, exchange_rate=Decimal("4")))

    def group(self, name: str = "Group") -> AccountGroup:
        return self.add(AccountGroup(user_id=self.user.id, name=name))

    def account(self, name: str = "Account", currency: Currency | None = None, group: AccountGroup | None = None):
        return self.add(
            BankAccount(
                user_id=self.user.id,
                bank_account_group_id=(group or self.group(f"{name} group")).id,
                currency_id=(currency.id if currency else self.user.base_currency_id),
                name=name,
            )
        )

    def income_category(self, name: str = "Salary", parent: IncomeCategory | None = None) -> IncomeCategory:
        return self.add(IncomeCategory(user_id=self.user.id, name=name, parent_id=parent.id if parent else None))

    def income(self, account: BankAccount, category: IncomeCategory | None = None, currency: Currency | None = None):
        return self.add(
            Income(
                user_id=self.user.id,
                bank_account_id=account.id,
                income_category_id=(category or self.income_category()).id,
                transaction_currency_id=(currency.id if currency else self.user.base_currency_id),
                amount_in_transaction_currency=Decimal("10.00"),
                amount_in_bank_account_currency=Decimal("10.00"),
            )
        )

    def shop(self) -> Shop:
        return self.add(Shop(user_id=self.user.id, name="Shop"))

    def expense(self, shop: Shop | None = None, currency: Currency | None = None) -> Expense:
        return self.add(
            Expense(
                user_id=self.user.id,
                shop_id=(shop or self.shop()).id,
                transaction_currency_id=(currency.id if currency else self.user.base_currency_id),
            )
        )

    def product_category(self, name: str = "Food", parent: ProductCategory | None = None) -> ProductCategory:
        return self.add(ProductCategory(user_id=self.user.id, name=name, parent_id=parent.id if parent else None))

    def product(self, category: ProductCategory | None = None) -> Product:
        return self.add(
            Product(
                user_id=self.user.id,
                name="Bread",
                product_category_id=(category or self.product_category()).id,
                package_size=Decimal("1"),
                unit="pcs",
            )
        )


@pytest.fixture
def make(session: Session, test_user: User) -> Factory:
    return Factory(session, test_user)


def assert_refused(action, message: str) -> None:
    with pytest.raises(InvalidInputError) as exc:
        action()
    assert message in exc.value.detail


def test_account_group_with_accounts(session: Session, test_user: User, make: Factory):
    group = make.group()
    make.account(group=group)
    assert_refused(lambda: delete_account_group(session, test_user.id, group.id), "has bank accounts")


def test_bank_account_with_income(session: Session, test_user: User, make: Factory):
    account = make.account()
    make.income(account)
    assert_refused(lambda: delete_bank_account(session, test_user.id, account.id), "has income transactions")


@pytest.mark.parametrize("side", ["from", "to"])
def test_bank_account_with_transfer(session: Session, test_user: User, make: Factory, side: str):
    account, other = make.account("A"), make.account("B")
    source, destination = (account, other) if side == "from" else (other, account)
    make.add(
        Transfer(
            user_id=test_user.id,
            from_account_id=source.id,
            to_account_id=destination.id,
            amount_in_source_currency=Decimal("1.00"),
            amount_in_destination_currency=Decimal("1.00"),
        )
    )
    assert_refused(lambda: delete_bank_account(session, test_user.id, account.id), "has transfer transactions")


def test_bank_account_with_expense_split(session: Session, test_user: User, make: Factory):
    account = make.account()
    make.add(
        ExpensePaymentSplit(
            user_id=test_user.id,
            expense_id=make.expense().id,
            bank_account_id=account.id,
            amount_in_transaction_currency=Decimal("1.00"),
            amount_in_bank_account_currency=Decimal("1.00"),
        )
    )
    assert_refused(lambda: delete_bank_account(session, test_user.id, account.id), "has expense transactions")


def test_currency_with_bank_account(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    make.account(currency=currency)
    assert_refused(lambda: delete_currency(session, test_user.id, currency.id), "associated bank accounts")


def test_currency_with_income(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    make.income(make.account(), currency=currency)
    assert_refused(lambda: delete_currency(session, test_user.id, currency.id), "associated income transactions")


def test_currency_with_expense(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    make.expense(currency=currency)
    assert_refused(lambda: delete_currency(session, test_user.id, currency.id), "associated expense transactions")


@pytest.mark.parametrize("linked", ["income", "expense", "bank_account"])
def test_linked_currency_cannot_change_iso_code(session: Session, test_user: User, make: Factory, linked: str):
    currency = make.currency()
    if linked == "income":
        make.income(make.account(), currency=currency)
    elif linked == "expense":
        make.expense(currency=currency)
    else:
        make.account(currency=currency)
    assert_refused(
        lambda: update_currency(session, test_user.id, currency.id, CurrencyUpdate.model_validate({"iso_code": "EUX"})),
        "has linked transactions",
    )


def test_unlinked_currency_can_change_iso_code(session: Session, test_user: User, make: Factory):
    currency = make.currency()
    assert (
        update_currency(session, test_user.id, currency.id, CurrencyUpdate.model_validate({"iso_code": "EUX"})).iso_code
        == "EUX"
    )


def test_income_category_with_income(session: Session, test_user: User, make: Factory):
    category = make.income_category()
    make.income(make.account(), category=category)
    assert_refused(lambda: delete_income_category(session, test_user.id, category.id), "has associated incomes")


def test_income_category_with_subcategory(session: Session, test_user: User, make: Factory):
    parent = make.income_category("Parent")
    make.income_category("Child", parent=parent)
    assert_refused(lambda: delete_income_category(session, test_user.id, parent.id), "has subcategories")


def test_liability_category_with_liability(session: Session, test_user: User, make: Factory):
    category = make.add(LiabilityCategory(user_id=test_user.id, name="Loans"))
    make.add(
        Liability(
            user_id=test_user.id,
            liability_category_id=category.id,
            transaction_currency_id=test_user.base_currency_id,
            name="Loan",
            principal_amount=Decimal("100.00"),
        )
    )
    assert_refused(lambda: delete_liability_category(session, test_user.id, category.id), "has associated liabilities")


def test_product_with_expense_item(session: Session, test_user: User, make: Factory):
    product = make.product()
    make.add(
        ExpenseItem(
            user_id=test_user.id,
            expense_id=make.expense().id,
            product_id=product.id,
            quantity=Decimal("1"),
            unit_price=Decimal("1.00"),
        )
    )
    assert_refused(lambda: delete_product(session, test_user.id, product.id), "associated expense items")


def test_product_category_with_product(session: Session, test_user: User, make: Factory):
    category = make.product_category()
    make.product(category=category)
    assert_refused(lambda: delete_product_category(session, test_user.id, category.id), "has products")


def test_product_category_with_subcategory(session: Session, test_user: User, make: Factory):
    parent = make.product_category("Parent")
    make.product_category("Child", parent=parent)
    assert_refused(lambda: delete_product_category(session, test_user.id, parent.id), "has subcategories")


def test_shop_with_expense(session: Session, test_user: User, make: Factory):
    shop = make.shop()
    make.expense(shop=shop)
    assert_refused(lambda: delete_shop(session, test_user.id, shop.id), "has associated expenses")

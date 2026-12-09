from decimal import Decimal

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.app.models import (
    AccountGroup,
    BankAccount,
    Expense,
    ExpensePaymentSplit,
    Income,
    IncomeCategory,
    Liability,
    LiabilityCategory,
    Shop,
    User,
)


@pytest.fixture
def account(session: Session, test_user: User) -> BankAccount:
    group = AccountGroup(user_id=test_user.id, name="Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id, bank_account_group_id=group.id, currency_id=test_user.base_currency_id, name="Main"
    )
    session.add(account)
    session.flush()
    return account


@pytest.fixture
def savings(session: Session, test_user: User, account: BankAccount) -> BankAccount:
    savings = BankAccount(
        user_id=test_user.id,
        bank_account_group_id=account.bank_account_group_id,
        currency_id=test_user.base_currency_id,
        name="Savings",
    )
    session.add(savings)
    session.flush()
    return savings


def make_liability(session: Session, user: User, principal: str = "1000.00") -> Liability:
    category = session.scalars(select(LiabilityCategory)).first()
    if category is None:
        category = LiabilityCategory(user_id=user.id, name="Loans")
        session.add(category)
        session.flush()
    liability = Liability(
        user_id=user.id,
        liability_category_id=category.id,
        transaction_currency_id=user.base_currency_id,
        name=f"Loan {principal}",
        principal_amount=Decimal(principal),
    )
    session.add(liability)
    session.flush()
    return liability


def add_income(session: Session, user: User, account: BankAccount, amount: str, liability: Liability | None) -> None:
    category = session.scalars(select(IncomeCategory)).first()
    if category is None:
        category = IncomeCategory(user_id=user.id, name="Loan payout")
        session.add(category)
        session.flush()
    session.add(
        Income(
            user_id=user.id,
            bank_account_id=account.id,
            income_category_id=category.id,
            transaction_currency_id=user.base_currency_id,
            amount_in_transaction_currency=Decimal(amount),
            amount_in_bank_account_currency=Decimal(amount),
            liability_id=liability.id if liability else None,
        )
    )
    session.flush()


def add_expense(
    session: Session, user: User, payments: list[tuple[BankAccount, str]], liability: Liability | None
) -> None:
    """An expense paid by one split per (account, amount) in `payments`."""
    shop = session.scalars(select(Shop)).first()
    if shop is None:
        shop = Shop(user_id=user.id, name="Bank")
        session.add(shop)
        session.flush()
    expense = Expense(
        user_id=user.id,
        shop_id=shop.id,
        transaction_currency_id=user.base_currency_id,
        liability_id=liability.id if liability else None,
    )
    session.add(expense)
    session.flush()
    for account, amount in payments:
        session.add(
            ExpensePaymentSplit(
                user_id=user.id,
                expense_id=expense.id,
                bank_account_id=account.id,
                amount_in_transaction_currency=Decimal(amount),
                amount_in_bank_account_currency=Decimal(amount),
            )
        )
    session.flush()


def test_totals_without_linked_records(session: Session, test_user: User):
    liability = make_liability(session, test_user)
    session.commit()

    assert liability.total_disbursed == Decimal("0.00")
    assert liability.total_repaid == Decimal("0.00")
    assert liability.total_interest == Decimal("-1000.00")
    assert liability.remaining_balance == Decimal("1000.00")
    assert liability.is_settled is False


def test_totals_count_only_linked_records(
    session: Session, test_user: User, account: BankAccount, savings: BankAccount
):
    liability = make_liability(session, test_user)
    other = make_liability(session, test_user, principal="50.00")

    add_income(session, test_user, account, "600.00", liability)
    add_income(session, test_user, account, "400.00", liability)
    add_income(session, test_user, account, "999.00", None)  # unrelated
    add_income(session, test_user, account, "50.00", other)  # another liability

    add_expense(session, test_user, [(account, "100.00"), (savings, "50.25")], liability)  # paid from two accounts
    add_expense(session, test_user, [(account, "200.00")], liability)
    add_expense(session, test_user, [(account, "777.00")], None)  # unrelated
    add_expense(session, test_user, [(account, "10.00")], other)
    session.commit()

    assert liability.total_disbursed == Decimal("1000.00")
    assert liability.total_repaid == Decimal("350.25")
    assert liability.total_interest == Decimal("-649.75")
    assert liability.remaining_balance == Decimal("649.75")
    assert liability.is_settled is False

    assert other.total_disbursed == Decimal("50.00")
    assert other.total_repaid == Decimal("10.00")


def test_settled_once_repaid_reaches_principal(session: Session, test_user: User, account: BankAccount):
    liability = make_liability(session, test_user, principal="300.00")
    add_expense(session, test_user, [(account, "150.00")], liability)
    add_expense(session, test_user, [(account, "165.50")], liability)
    session.commit()

    assert liability.total_repaid == Decimal("315.50")
    assert liability.total_interest == Decimal("15.50")
    assert liability.remaining_balance == Decimal("-15.50")
    assert liability.is_settled is True


def test_total_repaid_when_loaded_through_expense_join(session: Session, test_user: User, account: BankAccount):
    """The outer query already selects from expenses; the subquery must still sum all of the liability's expenses."""
    liability = make_liability(session, test_user)
    add_expense(session, test_user, [(account, "100.00")], liability)
    add_expense(session, test_user, [(account, "200.00")], liability)
    session.commit()
    session.expunge_all()

    expenses = session.scalars(select(Expense).options(joinedload(Expense.liability))).unique().all()

    liabilities = [expense.liability for expense in expenses]
    assert len(liabilities) == 2
    assert {loaded.total_repaid for loaded in liabilities if loaded is not None} == {Decimal("300.00")}


def test_liability_list_api_totals(client, session: Session, test_user: User, account: BankAccount):
    liability = make_liability(session, test_user)
    add_income(session, test_user, account, "1000.00", liability)
    add_expense(session, test_user, [(account, "250.00")], liability)
    session.commit()

    response = client.get("/api/liabilities")

    assert response.status_code == 200
    [data] = response.json()
    assert data["total_disbursed"] == "1000.00"
    assert data["total_repaid"] == "250.00"
    assert data["total_interest"] == "-750.00"
    assert data["remaining_balance"] == "750.00"
    assert data["is_settled"] is False

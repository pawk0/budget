"""A liability's money moves through its LOAN account; its totals come from that account's records."""

from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.app.crud.bank_accounts import update_bank_account
from backend.app.crud.liabilities import create_liability, get_liability, update_liability
from backend.app.enums import AccountKind
from backend.app.exceptions import InvalidInputError
from backend.app.models.bank_account import BankAccount
from backend.app.models.liability import Liability
from backend.app.models.transfer import Transfer
from backend.app.models.user import User
from backend.app.schemas.bank_account import BankAccountUpdate
from backend.app.schemas.liability import LiabilityCreate, LiabilityUpdate
from backend.tests.conftest import Factory

NOW = "2026-01-15T12:00:00+00:00"


def assert_refused(action, message: str) -> None:
    with pytest.raises(InvalidInputError) as exc:
        action()
    assert message in exc.value.detail


def totals(session: Session, test_user: User, liability: Liability) -> tuple[str, str, str, bool]:
    session.expire_all()
    loaded = get_liability(session, test_user.id, liability.id)
    return (str(loaded.total_borrowed), str(loaded.total_repaid), str(loaded.amount_owed), loaded.is_settled)


def test_installment_purchase(session: Session, test_user: User, make: Factory):
    """A 5000 phone: 1000 paid down from checking, 4000 financed, repaid in installments."""
    checking, loan = make.account(), make.loan_account()
    liability = make.liability(loan, principal="4000.00")

    purchase = make.expense()
    make.payment_split(purchase, checking, "1000.00")
    make.payment_split(purchase, loan, "4000.00")
    assert totals(session, test_user, liability) == ("4000.00", "0.00", "4000.00", False)

    for _ in range(7):
        make.transfer(checking, loan, "500.00")
    assert totals(session, test_user, liability) == ("4000.00", "3500.00", "500.00", False)

    make.transfer(checking, loan, "500.00")
    assert totals(session, test_user, liability) == ("4000.00", "4000.00", "0.00", True)
    session.refresh(loan)
    assert loan.balance == Decimal("0.00")


def test_cash_loan_with_fee_and_interest(session: Session, test_user: User, make: Factory):
    """10,000 borrowed, a 200 fee kept by the lender, 800 interest, repaid as 12 x 900."""
    checking, loan = make.account(), make.loan_account()
    liability = make.liability(loan, principal="10000.00")

    make.transfer(loan, checking, "9800.00")  # payout
    make.payment_split(make.expense(), loan, "200.00")  # fee
    make.payment_split(make.expense(), loan, "800.00")  # interest, from the agreement
    make.transfer(checking, loan, "900.00")
    assert totals(session, test_user, liability) == ("10800.00", "900.00", "9900.00", False)

    for _ in range(11):  # 11 installments reach the principal, but one is still due
        make.transfer(checking, loan, "900.00")
    assert totals(session, test_user, liability) == ("10800.00", "10800.00", "0.00", True)


def test_amount_owed_matches_the_account_balance(session: Session, test_user: User, make: Factory):
    checking, loan = make.account(), make.loan_account()
    liability = make.liability(loan)
    make.payment_split(make.expense(), loan, "300.00")
    make.transfer(loan, checking, "200.00")
    make.transfer(checking, loan, "150.00")
    make.income(loan, amount="20.00")  # e.g. a refund from the lender

    loaded = get_liability(session, test_user.id, liability.id)
    session.refresh(loan)
    assert loaded.amount_owed == Decimal("330.00") == -loan.balance


def test_nothing_borrowed_is_not_settled(session: Session, test_user: User, make: Factory):
    assert totals(session, test_user, make.liability()) == ("0.00", "0.00", "0.00", False)


def test_overpaid_is_settled_with_negative_amount_owed(session: Session, test_user: User, make: Factory):
    checking, loan = make.account(), make.loan_account()
    liability = make.liability(loan)
    make.transfer(loan, checking, "100.00")
    make.transfer(checking, loan, "120.00")
    assert totals(session, test_user, liability) == ("100.00", "120.00", "-20.00", True)


def test_totals_count_only_the_own_account(session: Session, test_user: User, make: Factory):
    checking = make.account()
    liability, other = make.liability(), make.liability()
    make.transfer(make.loan_account(), checking, "100.00")
    make.transfer(other.bank_account, checking, "50.00")
    make.transfer(checking, other.bank_account, "10.00")
    make.payment_split(make.expense(), checking, "70.00")
    assert totals(session, test_user, liability) == ("0.00", "0.00", "0.00", False)
    assert totals(session, test_user, other) == ("50.00", "10.00", "40.00", False)


def test_totals_when_loaded_through_transfer_join(session: Session, test_user: User, make: Factory):
    """The outer query already selects from transfers; the subqueries must still sum all of the account's."""
    checking, loan = make.account(), make.loan_account()
    make.liability(loan)
    make.transfer(checking, loan, "100.00")
    make.transfer(checking, loan, "200.00")
    session.expire_all()

    statement = select(Transfer).options(
        joinedload(Transfer.to_account)
        .joinedload(BankAccount.liability)
        .undefer(Liability.total_repaid)
        .undefer(Liability.total_borrowed)
    )
    transfers = session.scalars(statement).unique().all()

    assert len(transfers) == 2
    assert {t.to_account.liability.total_repaid for t in transfers if t.to_account.liability} == {Decimal("300.00")}


def liability_body(account: BankAccount, make: Factory) -> LiabilityCreate:
    return LiabilityCreate.model_validate(
        {
            "bank_account_id": account.id,
            "liability_category_id": make.liability_category().id,
            "principal_amount": "100.00",
            "start_date": NOW,
        }
    )


def test_account_must_be_a_loan_account(session: Session, test_user: User, make: Factory):
    body = liability_body(make.account(), make)
    assert_refused(lambda: create_liability(session, test_user.id, body), "must be a loan account")

    liability = make.liability()
    update = LiabilityUpdate.model_validate({"bank_account_id": make.account().id})
    assert_refused(lambda: update_liability(session, test_user.id, liability.id, update), "must be a loan account")


def test_loan_account_has_one_liability(session: Session, test_user: User, make: Factory):
    taken = make.liability()
    body = liability_body(taken.bank_account, make)
    assert_refused(lambda: create_liability(session, test_user.id, body), "already belongs to another liability")

    other = make.liability()
    update = LiabilityUpdate.model_validate({"bank_account_id": taken.bank_account_id})
    assert_refused(
        lambda: update_liability(session, test_user.id, other.id, update), "already belongs to another liability"
    )


def test_liability_can_keep_or_move_to_a_free_loan_account(session: Session, test_user: User, make: Factory):
    liability = make.liability()
    same = LiabilityUpdate.model_validate({"bank_account_id": liability.bank_account_id})
    assert update_liability(session, test_user.id, liability.id, same).bank_account_id == liability.bank_account_id

    free = make.loan_account()
    moved = LiabilityUpdate.model_validate({"bank_account_id": free.id})
    assert update_liability(session, test_user.id, liability.id, moved).bank_account_id == free.id


def test_loan_account_with_liability_cannot_change_kind(session: Session, test_user: User, make: Factory):
    liability = make.liability()
    update = BankAccountUpdate.model_validate({"kind": "own"})
    assert_refused(
        lambda: update_bank_account(session, test_user.id, liability.bank_account_id, update),
        "Cannot change the kind of a loan account that has a liability",
    )


def test_account_kind_can_change_without_liability(session: Session, test_user: User, make: Factory):
    account = make.account()
    to_loan = BankAccountUpdate.model_validate({"kind": "loan"})
    assert update_bank_account(session, test_user.id, account.id, to_loan).kind == AccountKind.LOAN
    to_own = BankAccountUpdate.model_validate({"kind": "own"})
    assert update_bank_account(session, test_user.id, account.id, to_own).kind == AccountKind.OWN


def test_deleting_liability_keeps_its_account(client: TestClient, session: Session, make: Factory):
    liability = make.liability()
    account_id = liability.bank_account_id
    assert client.delete(f"/api/liabilities/{liability.id}").status_code == 204
    assert client.get(f"/api/bank-accounts/{account_id}").status_code == 200


def test_bank_account_kind_defaults_to_own(client: TestClient, make: Factory, test_user: User):
    body = {"name": "Main", "bank_account_group_id": make.group().id, "currency_id": test_user.base_currency_id}
    assert client.post("/api/bank-accounts", json=body).json()["kind"] == "own"
    response = client.post("/api/bank-accounts", json={**body, "name": "Loan", "kind": "loan"})
    assert response.json()["kind"] == "loan"
    assert client.post("/api/bank-accounts", json={**body, "name": "Bad", "kind": "other"}).status_code == 422


@pytest.mark.parametrize(
    "field, value",
    [("principal_amount", "0.00"), ("installment_count", 0), ("installment_amount", "-1.00")],
)
def test_terms_must_be_positive(client: TestClient, make: Factory, field: str, value):
    body = {
        "bank_account_id": make.loan_account().id,
        "liability_category_id": make.liability_category().id,
        "principal_amount": "100.00",
        "start_date": NOW,
        field: value,
    }
    assert client.post("/api/liabilities", json=body).status_code == 422


def test_liability_list_api_totals(client: TestClient, make: Factory):
    checking, loan = make.account(), make.loan_account()
    make.liability(loan)
    make.transfer(loan, checking, "1000.00")
    make.transfer(checking, loan, "250.00")

    response = client.get("/api/liabilities")

    assert response.status_code == 200
    [data] = response.json()
    assert data["bank_account_id"] == loan.id
    assert data["total_borrowed"] == "1000.00"
    assert data["total_repaid"] == "250.00"
    assert data["amount_owed"] == "750.00"
    assert data["is_settled"] is False

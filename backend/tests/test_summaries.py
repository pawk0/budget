"""Summaries: income against spending per month, spending broken down, and net worth.

They count what crosses the boundary of the user's own accounts (see AccountKind): an installment into a loan account
is spending, a loan payout is borrowed, and money moved between two own accounts is neither.
"""

from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.models.bank_account import BankAccount
from backend.app.models.product import Product
from backend.app.models.shop import Shop
from backend.app.utils import utcnow
from backend.tests.conftest import Factory

JAN = datetime(2026, 1, 15, 12, tzinfo=UTC)
FEB = datetime(2026, 2, 15, 12, tzinfo=UTC)


def get(client: TestClient, path: str, **params: Any) -> dict[str, Any]:
    response = client.get(f"/api/summaries/{path}", params=params)
    assert response.status_code == 200, response.json()
    return response.json()


def expense(
    client: TestClient,
    make: Factory,
    on: datetime = JAN,
    shop: Shop | None = None,
    items: Sequence[tuple[Product, str, str]] = (),
    paid: Sequence[tuple[BankAccount, str]] = (),
) -> int:
    """An expense created through the API, with items (product, quantity, unit price) and payments (account, amount)."""
    body = {
        "shop_id": (shop or make.shop()).id,
        "transaction_currency_id": make.user.base_currency_id,
        "expense_date": on.isoformat(),
        "items": [{"product_id": p.id, "quantity": q, "unit_price": price} for p, q, price in items],
        "payment_splits": [
            {"bank_account_id": a.id, "amount_in_transaction_currency": x, "amount_in_bank_account_currency": x}
            for a, x in paid
        ],
    }
    response = client.post("/api/expenses", json=body)
    assert response.status_code == 201, response.json()
    return response.json()["id"]


def flows(
    income: str = "0.00", spending: str = "0.00", borrowed: str = "0.00", net: str | None = None
) -> dict[str, str]:
    if net is None:
        net = str(Decimal(income) - Decimal(spending))
    return {"income": income, "spending": spending, "borrowed": borrowed, "net": net}


# Monthly summary


def test_monthly_counts_what_crosses_the_boundary_of_own_accounts(
    client: TestClient, make: Factory, make_other: Factory
) -> None:
    wallet, savings, loan = make.account(), make.account(), make.loan_account()
    make.income(account=wallet, amount="100.00", on=JAN)
    make.income(account=loan, amount="5.00", on=JAN)  # a refund from the lender: repays the loan, isn't income
    expense(client, make, JAN, paid=[(wallet, "30.00"), (loan, "20.00")])  # the loan part counts through installments
    make.transfer(source=wallet, destination=loan, amount="25.00", on=FEB)  # installment
    make.transfer(source=loan, destination=wallet, amount="200.00", on=FEB)  # loan payout
    make.transfer(source=wallet, destination=savings, amount="50.00", on=FEB)  # between own accounts
    make_other.income(amount="999.00", on=JAN)

    summary = get(client, "monthly", from_month="2026-01", to_month="2026-03")
    assert summary["months"] == [
        {"month": "2026-01", **flows("100.00", "30.00")},
        {"month": "2026-02", **flows("0.00", "25.00", "200.00", net="-25.00")},
        {"month": "2026-03", **flows()},
    ]
    assert summary["total"] == flows("100.00", "55.00", "200.00")


def test_months_are_whole_utc_months(client: TestClient, make: Factory) -> None:
    make.income(amount="1.00", on=datetime(2025, 12, 31, 23, 59, 59, tzinfo=UTC))
    make.income(amount="2.00", on=datetime(2026, 1, 1, tzinfo=UTC))
    make.income(amount="4.00", on=datetime(2026, 1, 31, 23, 59, 59, tzinfo=UTC))
    make.income(amount="8.00", on=datetime(2026, 2, 1, tzinfo=UTC))

    summary = get(client, "monthly", from_month="2026-01", to_month="2026-01")
    assert summary["months"] == [{"month": "2026-01", **flows("6.00")}]


def test_monthly_defaults_to_the_last_12_months(client: TestClient, make: Factory) -> None:
    make.income(amount="3.00")  # now
    this_month = utcnow().strftime("%Y-%m")

    months = get(client, "monthly")["months"]
    assert len(months) == 12
    assert months[-1] == {"month": this_month, **flows("3.00")}
    assert get(client, "monthly", from_month=this_month)["months"] == [months[-1]]
    assert len(get(client, "monthly", to_month="2026-03")["months"]) == 12


def test_monthly_converts_to_the_base_currency(client: TestClient, make: Factory) -> None:
    eur = make.currency("EUR", rate="4")
    make.income(account=make.account(currency=eur), currency=eur, amount="10.00", on=JAN)
    assert get(client, "monthly", from_month="2026-01", to_month="2026-01")["total"]["income"] == "40.00"


@pytest.mark.parametrize(
    "params",
    [
        {"from_month": "2026-03", "to_month": "2026-02"},
        {"from_month": "2016-01", "to_month": "2026-01"},  # 121 months
        {"from_month": "2026-13"},
        {"to_month": "2026-1"},
        {"month": "2026-01"},
    ],
    ids=str,
)
def test_monthly_refuses_bad_ranges(client: TestClient, params: dict[str, str]) -> None:
    assert client.get("/api/summaries/monthly", params=params).status_code == 422


# Spending summary


@pytest.fixture
def spending(client: TestClient, make: Factory) -> dict[str, Any]:
    """Spending of 65.00 in January: 30.00 at one shop, 10.00 at another (plus 5.00 paid from a loan), and an
    installment of 25.00. Returns the rows by name."""
    wallet, loan = make.account(), make.loan_account()
    grocer, kiosk = make.shop("Grocer"), make.shop("Kiosk")
    food, drinks = make.product_category("Food"), make.product_category("Drinks")
    bread, juice = make.product(category=food), make.product(category=drinks)
    weekly = expense(
        client, make, JAN, grocer, items=[(bread, "2", "10.00"), (juice, "1", "10.00")], paid=[(wallet, "30.00")]
    )
    snack = expense(client, make, JAN, kiosk, paid=[(wallet, "10.00"), (loan, "5.00")])
    installment = make.transfer(source=wallet, destination=loan, amount="25.00", on=JAN)
    return {"weekly": weekly, "snack": snack, "installment": installment.id, "grocer": grocer, "food": food}


def groups(summary: dict[str, Any]) -> list[tuple[str, str]]:
    return [(group["name"], group["amount"]) for group in summary["groups"]]


def test_spending_by_shop(client: TestClient, spending: dict[str, Any]) -> None:
    summary = get(client, "spending", group_by="shop")
    assert groups(summary) == [("Grocer", "30.00"), ("Kiosk", "10.00")]
    assert summary["groups"][0]["id"] == spending["grocer"].id
    assert (summary["other"], summary["total"]) == ("25.00", "65.00")  # the installment has no shop


def test_spending_by_tag(client: TestClient, make: Factory, spending: dict[str, Any]) -> None:
    home, monthly = make.tag("Home"), make.tag("Monthly")
    client.post(f"/api/expenses/{spending['weekly']}/tags/{home.id}")
    client.post(f"/api/expenses/{spending['weekly']}/tags/{monthly.id}")
    client.post(f"/api/transfers/{spending['installment']}/tags/{monthly.id}")

    summary = get(client, "spending", group_by="tag")
    assert groups(summary) == [("Monthly", "55.00"), ("Home", "30.00")]  # 85.00 together: tags overlap
    assert (summary["other"], summary["total"]) == ("10.00", "65.00")  # the snack has no tag


def test_spending_by_product_category_shares_payments_by_item_price(
    client: TestClient, spending: dict[str, Any]
) -> None:
    summary = get(client, "spending", group_by="product_category")
    assert groups(summary) == [("Food", "20.00"), ("Drinks", "10.00")]
    assert summary["groups"][0]["id"] == spending["food"].id
    # The installment, and the snack, which has no items.
    assert (summary["other"], summary["total"]) == ("35.00", "65.00")


def test_category_shares_follow_what_was_paid_and_add_up(client: TestClient, make: Factory) -> None:
    wallet = make.account()
    a, b, c = (make.product(category=make.product_category(name)) for name in ("A", "B", "C"))
    # Items worth 3.00, of which 1.00 was paid from an own account: a third of a cent each way.
    expense(client, make, JAN, items=[(a, "1", "1.00"), (b, "1", "1.00"), (c, "1", "1.00")], paid=[(wallet, "1.00")])

    summary = get(client, "spending", group_by="product_category")
    assert groups(summary) == [("A", "0.33"), ("B", "0.33"), ("C", "0.33")]
    assert (summary["other"], summary["total"]) == ("0.01", "1.00")


@pytest.mark.usefixtures("spending")
def test_spending_over_a_range_of_days(client: TestClient, make: Factory) -> None:
    expense(client, make, FEB, paid=[(make.account(), "7.00")])
    assert get(client, "spending", group_by="shop", date_from="2026-02-01")["total"] == "7.00"
    assert get(client, "spending", group_by="shop", date_to="2026-01-31")["total"] == "65.00"
    assert get(client, "spending", group_by="shop")["total"] == "72.00"


@pytest.mark.usefixtures("spending")
def test_spending_total_matches_the_monthly_summary(client: TestClient) -> None:
    monthly = get(client, "monthly", from_month="2026-01", to_month="2026-01")
    for group_by in ("shop", "tag", "product_category"):
        assert get(client, "spending", group_by=group_by)["total"] == monthly["total"]["spending"]


@pytest.mark.parametrize(
    "params",
    [{}, {"group_by": "account"}, {"group_by": "shop", "date_from": "2026-02-02", "date_to": "2026-02-01"}],
    ids=str,
)
def test_spending_refuses_bad_parameters(client: TestClient, params: dict[str, str]) -> None:
    assert client.get("/api/summaries/spending", params=params).status_code == 422


# Net worth


def test_net_worth_adds_up_the_accounts_included_in_totals(client: TestClient, make: Factory, session: Session) -> None:
    wallet, loan = make.account(), make.loan_account()
    make.income(account=wallet, amount="300.00")
    make.transfer(source=loan, destination=wallet, amount="1000.00")  # borrowed: wallet +1000, loan -1000
    make.transfer(source=wallet, destination=loan, amount="100.00")  # an installment: loan -900
    eur = make.currency("EUR", rate="4.5")
    make.income(account=make.account(currency=eur), currency=eur, amount="10.00")  # 45.00 at the latest rate
    excluded = make.account()
    excluded.is_included_in_total = False
    session.commit()
    make.income(account=excluded, amount="5000.00")

    assert get(client, "net-worth") == {"total": "345.00", "own_accounts": "1245.00", "loan_accounts": "-900.00"}


def test_net_worth_with_no_accounts(client: TestClient) -> None:
    assert get(client, "net-worth") == {"total": "0.00", "own_accounts": "0.00", "loan_accounts": "0.00"}


@pytest.mark.parametrize("path", ["monthly", "spending?group_by=shop", "net-worth"])
def test_requires_authentication(client: TestClient, path: str) -> None:
    client.headers.pop("Authorization")
    assert client.get(f"/api/summaries/{path}").status_code == 401

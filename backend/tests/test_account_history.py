"""An account's history: its incomes, expense payments and transfers in one list, with the balance after each."""

from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.app.models.bank_account import BankAccount
from backend.tests.conftest import Factory


def day(number: int) -> datetime:
    return datetime(2026, 1, number, 12, tzinfo=UTC)


def history(client: TestClient, account: BankAccount, **params: Any) -> dict[str, Any]:
    response = client.get(f"/api/bank-accounts/{account.id}/history", params=params)
    assert response.status_code == 200, response.json()
    return response.json()


def entries(client: TestClient, account: BankAccount, **params: Any) -> list[tuple[str, str, str]]:
    """(kind, amount, balance) of each entry of a page."""
    return [(e["kind"], e["amount"], e["balance"]) for e in history(client, account, **params)["items"]]


def transfer(
    client: TestClient, source: BankAccount, destination: BankAccount, out: str, into: str, on: datetime
) -> int:
    body = {
        "from_account_id": source.id,
        "to_account_id": destination.id,
        "amount_in_source_currency": out,
        "amount_in_destination_currency": into,
        "transfer_date": on.isoformat(),
    }
    response = client.post("/api/transfers", json=body)
    assert response.status_code == 201, response.json()
    return response.json()["id"]


def test_history_merges_every_kind_with_running_balances(client: TestClient, make: Factory) -> None:
    wallet, savings = make.account(), make.account()
    category, shop = make.income_category(), make.shop()
    income = make.income(account=wallet, category=category, amount="100.00", on=day(1))
    expense = make.expense(shop=shop, on=day(2))
    make.payment_split(expense=expense, account=wallet, amount="30.00")
    make.payment_split(expense=expense, account=savings, amount="1.00")  # paid partly from another account
    out = make.transfer(source=wallet, destination=savings, amount="20.00", on=day(3))
    into = make.transfer(source=savings, destination=wallet, amount="5.00", on=day(4))
    make.income(amount="999.00", on=day(1))  # another account

    page = history(client, wallet)
    assert page["total"] == 4
    assert [{k: e[k] for k in ("kind", "id", "amount", "balance")} for e in page["items"]] == [
        {"kind": "transfer_in", "id": into.id, "amount": "5.00", "balance": "55.00"},
        {"kind": "transfer_out", "id": out.id, "amount": "-20.00", "balance": "50.00"},
        {"kind": "expense", "id": expense.id, "amount": "-30.00", "balance": "70.00"},
        {"kind": "income", "id": income.id, "amount": "100.00", "balance": "100.00"},
    ]
    refs = [(e["income_category_id"], e["shop_id"], e["other_account_id"]) for e in page["items"]]
    assert refs == [
        (None, None, savings.id),
        (None, None, savings.id),
        (None, shop.id, None),
        (category.id, None, None),
    ]
    assert page["items"][0]["date"] == "2026-01-04T12:00:00Z"

    # The newest balance is the account's balance.
    assert client.get(f"/api/bank-accounts/{wallet.id}").json()["balance"] == "55.00"


def test_balances_count_every_earlier_entry_on_any_page_or_range(client: TestClient, make: Factory) -> None:
    wallet = make.account()
    for number in range(1, 6):
        make.income(account=wallet, amount="10.00", on=day(number))

    assert entries(client, wallet, limit=2, offset=1) == [("income", "10.00", "40.00"), ("income", "10.00", "30.00")]
    assert entries(client, wallet, order="asc", limit=2) == [("income", "10.00", "10.00"), ("income", "10.00", "20.00")]
    in_range = history(client, wallet, date_from="2026-01-02", date_to="2026-01-03")
    assert ([(e["amount"], e["balance"]) for e in in_range["items"]], in_range["total"]) == (
        [("10.00", "30.00"), ("10.00", "20.00")],
        2,
    )


def test_entries_of_one_moment_keep_a_stable_order(client: TestClient, make: Factory) -> None:
    wallet = make.account()
    first, second = (make.income(account=wallet, amount=amount, on=day(1)) for amount in ("1.00", "2.00"))
    expense = make.expense(on=day(1))
    make.payment_split(expense=expense, account=wallet, amount="0.50")

    newest_first = history(client, wallet)["items"]
    oldest_first = history(client, wallet, order="asc")["items"]
    assert oldest_first == newest_first[::-1]
    # Same moment: by kind, then id, and each balance follows on from the one before.
    assert [(e["kind"], e["id"], e["balance"]) for e in oldest_first] == [
        ("expense", expense.id, "-0.50"),
        ("income", first.id, "0.50"),
        ("income", second.id, "2.50"),
    ]


def test_amounts_are_in_the_account_currency(client: TestClient, make: Factory) -> None:
    eur = make.currency("EUR", rate="4")
    wallet, euro_account = make.account(), make.account(currency=eur)
    transfer(client, wallet, euro_account, out="40.00", into="10.00", on=day(1))
    expense = make.expense(on=day(2))  # in the base currency
    body = {
        "bank_account_id": euro_account.id,
        "amount_in_transaction_currency": "8.00",
        "amount_in_bank_account_currency": "2.00",
    }
    assert client.post(f"/api/expenses/{expense.id}/payment-splits", json=body).status_code == 201

    assert entries(client, wallet) == [("transfer_out", "-40.00", "-40.00")]
    assert entries(client, euro_account) == [("expense", "-2.00", "8.00"), ("transfer_in", "10.00", "10.00")]


def test_balances_add_up_to_the_cent(client: TestClient, make: Factory) -> None:
    wallet = make.account()
    for number, amount in enumerate(["0.10", "0.20", "0.10", "0.07"], start=1):
        make.income(account=wallet, amount=amount, on=day(number))
    assert [balance for _, _, balance in entries(client, wallet, order="asc")] == ["0.10", "0.30", "0.40", "0.47"]


def test_empty_history(client: TestClient, make: Factory) -> None:
    assert history(client, make.account()) == {"items": [], "total": 0, "limit": 50, "offset": 0}


def test_only_the_users_own_accounts(client: TestClient, make_other: Factory) -> None:
    theirs = make_other.account()
    make_other.income(account=theirs)
    assert client.get(f"/api/bank-accounts/{theirs.id}/history").status_code == 404
    assert client.get("/api/bank-accounts/9999/history").status_code == 404


@pytest.mark.parametrize("params", [{"limit": 0}, {"order": "newest"}, {"tag_id": 1}], ids=str)
def test_invalid_parameters_are_refused(client: TestClient, make: Factory, params: dict[str, Any]) -> None:
    response = client.get(f"/api/bank-accounts/{make.account().id}/history", params=params)
    assert response.status_code == 422

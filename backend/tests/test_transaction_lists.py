"""Listing incomes, expenses and transfers: paging, sorting and filters."""

from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.tests.conftest import Factory

KINDS = ["incomes", "expenses", "transfers"]
each_kind = pytest.mark.parametrize("kind", KINDS)

DAY = datetime(2026, 3, 15, 12, tzinfo=UTC)


def add(make: Factory, kind: str, on: datetime = DAY) -> int:
    """A new row of `kind` dated `on`, with fresh related rows; returns its id."""
    create: dict[str, Callable[..., Any]] = {
        "incomes": make.income,
        "expenses": make.expense,
        "transfers": make.transfer,
    }
    return create[kind](on=on).id


def listed(client: TestClient, kind: str, **params: Any) -> dict[str, Any]:
    response = client.get(f"/api/{kind}", params=params)
    assert response.status_code == 200, response.json()
    return response.json()


def ids(client: TestClient, kind: str, **params: Any) -> list[int]:
    return [row["id"] for row in listed(client, kind, **params)["items"]]


@each_kind
def test_lists_newest_first_a_page_at_a_time(client: TestClient, make: Factory, kind: str) -> None:
    created = [add(make, kind, DAY.replace(day=day)) for day in (3, 1, 5, 2, 4)]
    newest_first = [created[i] for i in (2, 4, 0, 3, 1)]

    first = listed(client, kind, limit=2)
    assert [row["id"] for row in first["items"]] == newest_first[:2]
    assert (first["total"], first["limit"], first["offset"]) == (5, 2, 0)
    assert ids(client, kind, limit=2, offset=2) == newest_first[2:4]
    assert ids(client, kind, limit=2, offset=4) == newest_first[4:]
    assert ids(client, kind, limit=2, offset=6) == []
    assert ids(client, kind, order="asc") == newest_first[::-1]


@each_kind
def test_rows_of_one_moment_keep_a_stable_order(client: TestClient, make: Factory, kind: str) -> None:
    created = [add(make, kind) for _ in range(3)]
    assert ids(client, kind) == created[::-1]
    assert ids(client, kind, order="asc") == created
    assert ids(client, kind, limit=1, offset=1) == [created[1]]


@each_kind
def test_date_range_includes_both_whole_days_in_utc(client: TestClient, make: Factory, kind: str) -> None:
    before = add(make, kind, datetime(2026, 2, 28, 23, 59, 59, tzinfo=UTC))
    first = add(make, kind, datetime(2026, 3, 1, tzinfo=UTC))
    last = add(make, kind, datetime(2026, 3, 31, 23, 59, 59, tzinfo=UTC))
    after = add(make, kind, datetime(2026, 4, 1, tzinfo=UTC))

    assert ids(client, kind, date_from="2026-03-01", date_to="2026-03-31") == [last, first]
    assert ids(client, kind, date_from="2026-03-31") == [after, last]
    assert ids(client, kind, date_to="2026-03-01") == [first, before]
    assert ids(client, kind, date_from="2026-03-31", date_to="2026-03-31") == [last]


@each_kind
def test_tag_filter(client: TestClient, make: Factory, kind: str) -> None:
    tag = make.tag()
    tagged = add(make, kind)
    add(make, kind)
    assert client.post(f"/api/{kind}/{tagged}/tags/{tag.id}").status_code == 201

    assert ids(client, kind, tag_id=tag.id) == [tagged]
    assert ids(client, kind, tag_id=make.tag().id) == []


@each_kind
def test_other_users_rows_are_not_listed_or_counted(
    client: TestClient, make: Factory, make_other: Factory, kind: str
) -> None:
    mine = add(make, kind)
    add(make_other, kind)
    page = listed(client, kind)
    assert ([row["id"] for row in page["items"]], page["total"]) == ([mine], 1)


@each_kind
@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 501},
        {"offset": -1},
        {"order": "newest"},
        {"date_from": "2026-03-02", "date_to": "2026-03-01"},
        {"date_from": "yesterday"},
        {"shop": 1},  # unknown parameters are refused, not ignored
    ],
    ids=str,
)
def test_invalid_parameters_are_refused(client: TestClient, kind: str, params: dict[str, Any]) -> None:
    assert client.get(f"/api/{kind}", params=params).status_code == 422


def test_incomes_by_account(client: TestClient, make: Factory) -> None:
    account = make.account()
    income = make.income(account=account)
    make.income()
    assert ids(client, "incomes", bank_account_id=account.id) == [income.id]


def test_incomes_by_category_include_its_subcategories(client: TestClient, make: Factory) -> None:
    salary = make.income_category()
    bonus = make.income_category(parent=salary)
    yearly_bonus = make.income_category(parent=bonus)
    in_salary = make.income(category=salary, on=DAY.replace(day=1)).id
    in_bonus = make.income(category=bonus, on=DAY.replace(day=2)).id
    in_yearly_bonus = make.income(category=yearly_bonus, on=DAY.replace(day=3)).id
    make.income()  # another category

    assert ids(client, "incomes", income_category_id=salary.id) == [in_yearly_bonus, in_bonus, in_salary]
    assert ids(client, "incomes", income_category_id=bonus.id) == [in_yearly_bonus, in_bonus]
    assert ids(client, "incomes", income_category_id=9999) == []


def test_expenses_by_shop(client: TestClient, make: Factory) -> None:
    shop = make.shop()
    expense = make.expense(shop=shop)
    make.expense()
    assert ids(client, "expenses", shop_id=shop.id) == [expense.id]


def test_expenses_by_account_they_were_paid_from(client: TestClient, make: Factory) -> None:
    account = make.account()
    split = make.expense()
    make.payment_split(expense=split, account=account)
    make.payment_split(expense=split)  # paid partly from another account
    other = make.expense()
    make.payment_split(expense=other)
    make.expense()  # not paid yet

    page = listed(client, "expenses", bank_account_id=account.id)
    assert ([row["id"] for row in page["items"]], page["total"]) == ([split.id], 1)


def test_expenses_by_product_category_include_its_subcategories(
    client: TestClient, make: Factory, make_other: Factory
) -> None:
    food = make.product_category()
    dairy = make.product_category(parent=food)
    milk = make.expense(on=DAY.replace(day=1))
    make.expense_item(expense=milk, product=make.product(category=dairy))
    make.expense_item(expense=milk, product=make.product(category=dairy))  # two matching items, listed once
    bread = make.expense(on=DAY.replace(day=2))
    make.expense_item(expense=bread, product=make.product(category=food))
    make.expense_item(expense=make.expense())  # another category

    assert ids(client, "expenses", product_category_id=food.id) == [bread.id, milk.id]
    page = listed(client, "expenses", product_category_id=dairy.id)
    assert ([row["id"] for row in page["items"]], page["total"]) == ([milk.id], 1)
    assert ids(client, "expenses", product_category_id=make_other.product_category().id) == []


def test_transfers_by_account_on_either_side(client: TestClient, make: Factory) -> None:
    account = make.account()
    outgoing = make.transfer(source=account, on=DAY.replace(day=1)).id
    incoming = make.transfer(destination=account, on=DAY.replace(day=2)).id
    make.transfer()
    assert ids(client, "transfers", bank_account_id=account.id) == [incoming, outgoing]


def test_filters_combine(client: TestClient, make: Factory) -> None:
    shop = make.shop()
    account = make.account()
    match = make.expense(shop=shop, on=DAY)
    make.payment_split(expense=match, account=account)
    wrong_day = make.expense(shop=shop, on=DAY.replace(day=1))
    make.payment_split(expense=wrong_day, account=account)
    make.payment_split(expense=make.expense(shop=shop, on=DAY))  # another account

    params = {"shop_id": shop.id, "bank_account_id": account.id, "date_from": "2026-03-15"}
    assert ids(client, "expenses", **params) == [match.id]

"""Amounts in the base currency use the exchange rate of the transaction's day, so later rate changes leave them be.

Rates are kept per day in `exchange_rates`; `Currency.exchange_rate` is the latest one, used for what is held now
(account balances). The test user's base currency is PLN.
"""

from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.database import backfill_exchange_rate_history
from backend.app.models import Currency, ExchangeRate, Expense, ExpenseItem, Income, RateSource, Transfer, User
from backend.app.utils import utcnow
from backend.tests.conftest import Factory

JAN = date(2026, 1, 10)
MAR = date(2026, 3, 10)


def at(day: date) -> datetime:
    return datetime(day.year, day.month, day.day, 12, tzinfo=UTC)


def add_rate(make: Factory, currency: Currency, day: date, rate: str, quote: Currency | None = None) -> None:
    make.add(
        ExchangeRate(
            user_id=make.user.id,
            currency_id=currency.id,
            quote_currency_id=quote.id if quote else make.user.base_currency_id,
            rate_date=day,
            rate=Decimal(rate),
        )
    )


def income_on(make: Factory, currency: Currency, day: date, amount: str = "100.00") -> Income:
    # Paid into an account in the same currency, so no charged amount in the base currency stands in for the rate.
    return make.add(
        Income(
            user_id=make.user.id,
            bank_account_id=make.account(currency=currency).id,
            income_category_id=make.income_category().id,
            transaction_currency_id=currency.id,
            amount_in_transaction_currency=Decimal(amount),
            amount_in_bank_account_currency=Decimal(amount),
            income_date=at(day),
        )
    )


def in_base(session: Session, obj: Income | Expense | Transfer) -> Decimal:
    session.expire_all()
    session.refresh(obj)
    return obj.amount_in_user_currency


@pytest.fixture
def eur(make: Factory) -> Currency:
    currency = make.currency("EUR", rate="4.50")
    add_rate(make, currency, JAN, "4.00")
    add_rate(make, currency, MAR, "4.50")
    return currency


def test_transactions_use_the_rate_of_their_day(session: Session, make: Factory, eur: Currency):
    assert in_base(session, income_on(make, eur, JAN)) == Decimal("400.00")
    assert in_base(session, income_on(make, eur, date(2026, 2, 28))) == Decimal("400.00")  # Jan rate still applies
    assert in_base(session, income_on(make, eur, MAR)) == Decimal("450.00")
    assert in_base(session, income_on(make, eur, date(2025, 12, 1))) == Decimal("400.00")  # Before any rate: first


def test_expense_items_and_transfers_use_the_rate_of_their_day(session: Session, make: Factory, eur: Currency):
    expense = make.add(
        Expense(user_id=make.user.id, shop_id=make.shop().id, transaction_currency_id=eur.id, expense_date=at(JAN))
    )
    item = make.add(
        ExpenseItem(
            user_id=make.user.id,
            expense_id=expense.id,
            product_id=make.product().id,
            quantity=Decimal("2"),
            unit_price=Decimal("10.00"),
        )
    )
    transfer = make.add(
        Transfer(
            user_id=make.user.id,
            from_account_id=make.account(currency=eur).id,
            to_account_id=make.account(currency=make.currency("USD")).id,
            amount_in_source_currency=Decimal("10.00"),
            amount_in_destination_currency=Decimal("11.00"),
            transfer_date=at(JAN),
        )
    )

    assert in_base(session, expense) == Decimal("80.00")  # 20 EUR * 4.00, not today's 4.50
    assert item.unit_price_in_user_currency == Decimal("40.00")
    assert in_base(session, transfer) == Decimal("40.00")


def test_new_rate_leaves_recorded_amounts(client: TestClient, session: Session, make: Factory, eur: Currency):
    income = income_on(make, eur, JAN)

    response = client.post(
        "/api/currencies/update-rates", json={"updates": [{"iso_code": "EUR", "exchange_rate": "5"}]}
    )

    assert response.status_code == 200
    assert response.json()[0]["exchange_rate"] == "5.00000000"
    assert in_base(session, income) == Decimal("400.00")
    assert in_base(session, income_on(make, eur, utcnow().date())) == Decimal("500.00")


def test_rate_for_a_past_day_applies_until_the_next_rate(
    client: TestClient, session: Session, make: Factory, eur: Currency
):
    february = income_on(make, eur, date(2026, 2, 15))

    response = client.post(
        "/api/currencies/update-rates",
        json={"rate_date": "2026-02-01", "updates": [{"iso_code": "EUR", "exchange_rate": "4.20"}]},
    )

    assert response.status_code == 200
    assert in_base(session, february) == Decimal("420.00")
    session.refresh(eur)
    assert eur.exchange_rate == Decimal("4.50")  # A rate for a past day is not the latest one


def test_rate_for_a_future_day_is_refused(client: TestClient, eur: Currency):
    tomorrow = (utcnow().date() + timedelta(days=1)).isoformat()
    response = client.post(
        "/api/currencies/update-rates",
        json={"rate_date": tomorrow, "updates": [{"iso_code": "EUR", "exchange_rate": "4"}]},
    )
    assert response.status_code == 400


def test_same_day_rate_replaces_the_earlier_one(client: TestClient, session: Session, eur: Currency):
    for rate in ("4.6", "4.7"):
        client.post("/api/currencies/update-rates", json={"updates": [{"iso_code": "EUR", "exchange_rate": rate}]})

    rates = client.get(f"/api/currencies/{eur.id}/rates").json()
    assert [(r["rate_date"], r["rate"]) for r in rates] == [
        ("2026-01-10", "4.00000000"),
        ("2026-03-10", "4.50000000"),
        (utcnow().date().isoformat(), "4.70000000"),
    ]


def test_rate_of_a_used_currency_can_change(client: TestClient, session: Session, make: Factory, eur: Currency):
    income = income_on(make, eur, JAN)

    assert client.patch(f"/api/currencies/{eur.id}", json={"exchange_rate": "5"}).status_code == 200
    assert in_base(session, income) == Decimal("400.00")
    # Its other fields stay frozen.
    assert client.patch(f"/api/currencies/{eur.id}", json={"name": "Euro!"}).status_code == 400


def test_new_currency_starts_its_history(client: TestClient):
    created = client.post("/api/currencies", json={"name": "Dollar", "iso_code": "USD", "exchange_rate": "3.9"}).json()

    rates = client.get(f"/api/currencies/{created['id']}/rates").json()
    assert [(r["rate"], r["source"]) for r in rates] == [("3.90000000", "manual")]


def test_balances_use_the_latest_rate(session: Session, make: Factory, eur: Currency):
    income = income_on(make, eur, JAN)
    session.expire_all()
    assert income.bank_account.balance_in_user_currency == Decimal("450.00")


def test_changing_base_currency_keeps_rates_of_the_day(
    client: TestClient, session: Session, make: Factory, test_user: User, eur: Currency
):
    pln_id = test_user.base_currency_id
    usd = make.currency("USD", rate="3.60")
    add_rate(make, usd, JAN, "4.00")
    add_rate(make, usd, MAR, "3.60")
    january = income_on(make, eur, JAN)
    march = income_on(make, eur, MAR)
    pln = session.get_one(Currency, pln_id)
    pln_income = income_on(make, pln, JAN)

    assert client.patch("/api/users/me", json={"base_currency_id": usd.id}).status_code == 200

    assert in_base(session, january) == Decimal("100.00")  # 400 PLN at 4.00 PLN per USD
    assert in_base(session, march) == Decimal("125.00")  # 450 PLN at 3.60 PLN per USD
    assert in_base(session, pln_income) == Decimal("25.00")  # 100 PLN at 4.00
    # A rate entered now goes into the history in USD and leaves recorded amounts alone.
    client.post("/api/currencies/update-rates", json={"updates": [{"iso_code": "EUR", "exchange_rate": "2"}]})
    assert in_base(session, march) == Decimal("125.00")

    # Back to PLN: the original history applies again.
    assert client.patch("/api/users/me", json={"base_currency_id": pln_id}).status_code == 200
    assert in_base(session, january) == Decimal("400.00")
    assert in_base(session, march) == Decimal("450.00")


def test_backfill_gives_currencies_without_history_their_current_rate(session: Session, make: Factory, test_user: User):
    usd = make.currency("USD", rate="3.90")
    income = income_on(make, usd, JAN)

    backfill_exchange_rate_history(session)
    backfill_exchange_rate_history(session)  # Running again adds nothing

    rows = session.scalars(select(ExchangeRate).where(ExchangeRate.currency_id == usd.id)).all()
    assert [(row.rate, row.source, row.quote_currency_id) for row in rows] == [
        (Decimal("3.90000000"), RateSource.INITIAL, test_user.base_currency_id)
    ]
    usd.exchange_rate = Decimal("10")  # What a later rate does to the latest rate
    session.commit()
    assert in_base(session, income) == Decimal("390.00")

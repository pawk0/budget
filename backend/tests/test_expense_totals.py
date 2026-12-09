"""An expense's two totals: what its payment splits paid and what its items cost, each from its own rows only."""

from fastapi.testclient import TestClient

from backend.tests.conftest import Factory


def totals(client: TestClient, expense_id: int) -> dict[str, str]:
    body = client.get(f"/api/expenses/{expense_id}").json()
    return {key: body[key] for key in ("amount_paid", "amount_paid_in_user_currency", "items_total")}


def test_items_do_not_stand_in_for_payments(client: TestClient, make: Factory):
    expense = make.expense()
    assert totals(client, expense.id) == {
        "amount_paid": "0.00",
        "amount_paid_in_user_currency": "0.00",
        "items_total": "0.00",
    }

    make.expense_item(expense)  # 1 x 1.00
    assert totals(client, expense.id) == {
        "amount_paid": "0.00",
        "amount_paid_in_user_currency": "0.00",
        "items_total": "1.00",
    }

    make.payment_split(expense, amount="0.40")  # Partly entered: the totals disagree, and neither covers for the other.
    assert totals(client, expense.id) == {
        "amount_paid": "0.40",
        "amount_paid_in_user_currency": "0.40",
        "items_total": "1.00",
    }

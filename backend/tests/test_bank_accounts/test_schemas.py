import pytest
from pydantic import ValidationError

from backend.app.schemas import BankAccountCreate, BankAccountUpdate


@pytest.mark.parametrize(
    "test_data, expected",
    [
        ({"name": "Savings", "bank_account_group_id": 1, "currency_id": 1}, True),
        ({"name": "S", "bank_account_group_id": 1, "currency_id": 1}, False),  # too short
        ({"name": "Savings", "bank_account_group_id": 1}, False),  # missing currency
    ],
)
def test_bank_account_create_schema(test_data, expected):
    try:
        BankAccountCreate(**test_data)
        assert expected
    except ValidationError:
        assert not expected


@pytest.mark.parametrize(
    "test_data, expected",
    [
        ({"name": "New Name"}, True),
        ({"bank_account_group_id": 2}, True),
        ({"is_visible": False}, True),
        ({"name": "S"}, False),  # too short
    ],
)
def test_bank_account_update_schema(test_data, expected):
    try:
        BankAccountUpdate(**test_data)
        assert expected
    except ValidationError:
        assert not expected

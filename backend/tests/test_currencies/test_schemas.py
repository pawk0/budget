import pytest
from pydantic import ValidationError

from backend.app.schemas.currency import CurrencyCreate, CurrencyUpdate


# CurrencyCreate Schema Tests
@pytest.mark.parametrize(
    "test_data, expected",
    [
        # Valid cases
        ({"name": "US Dollar", "iso_code": "USD", "exchange_rate": "1.0", "is_custom": False}, True),
        ({"name": "Euro", "iso_code": "EUR", "exchange_rate": "0.85", "is_custom": False}, True),
        ({"name": "A" * 30, "iso_code": "ABC", "exchange_rate": "12345.67891234", "is_custom": True}, True),
        ({"name": "Bit", "iso_code": "BTC", "exchange_rate": "50000.00000001", "is_custom": True}, True),
        # Invalid cases
        ({"name": "US", "iso_code": "USD", "exchange_rate": "1.0", "is_custom": False}, False),  # Name too short
        ({"name": "A" * 31, "iso_code": "USD", "exchange_rate": "1.0", "is_custom": False}, False),  # Name too long
        ({"name": "Dollar", "iso_code": "US", "exchange_rate": "1.0", "is_custom": False}, False),  # ISO too short
        ({"name": "Dollar", "iso_code": "usd", "exchange_rate": "1.0", "is_custom": False}, False),  # ISO lowercase
        ({"name": "Dollar", "iso_code": "US1", "exchange_rate": "1.0", "is_custom": False}, False),  # Invalid ISO chars
        ({"name": "Dollar", "iso_code": "USD", "exchange_rate": "0", "is_custom": False}, False),  # Exchange rate zero
        ({"name": "Dollar", "iso_code": "USD", "exchange_rate": "-1.5", "is_custom": False}, False),  # Negative rate
    ],
)
def test_currency_create_schema(test_data, expected):
    try:
        CurrencyCreate(**test_data)
        assert expected
    except ValidationError:
        assert not expected


# CurrencyUpdate Schema Tests
@pytest.mark.parametrize(
    "update_data,valid",
    [
        # Valid partial updates
        ({"name": "New Name"}, True),
        ({"iso_code": "GBP"}, True),
        ({"exchange_rate": "1.5"}, True),
        ({"is_custom": True}, True),
        ({"name": "A" * 30}, True),  # Max length
        # Invalid updates
        ({"name": "A"}, False),  # Too short
        ({"name": "A" * 31}, False),  # Too long
        ({"iso_code": "GB"}, False),  # Too short
        ({"exchange_rate": "0"}, False),  # Zero
        ({"exchange_rate": "-1.5"}, False),  # Below Zero
        ({"iso_code": "123"}, False),  # Numbers in ISO
    ],
)
def test_currency_update_schema(update_data, valid):
    try:
        CurrencyUpdate(**update_data)
        assert valid
    except ValidationError:
        assert not valid

import pytest
from decimal import Decimal
from pydantic import ValidationError
from datetime import datetime
from backend.app.schemas.currency import (
    CurrencyCreate,
    CurrencyUpdate,
    CurrencyResponse
)
from backend.app.utils import utcnow


# CurrencyCreate Schema Tests
@pytest.mark.parametrize("name, iso_code, exchange_rate, is_custom, valid", [
    # Valid cases
    ("US Dollar", "USD", "1.0", False, True),
    ("Euro", "EUR", "0.85", True, True),
    ("A" * 30, "ABC", "12345.67891234", False, True),  # Max name length
    ("Bit", "BTC", "50000.00000001", True, True),

    # Invalid cases
    ("US", "USD", "1.0", False, False),  # Name too short
    ("A" * 31, "USD", "1.0", False, False),  # Name too long
    ("Dollar", "US", "1.0", False, False),  # ISO too short
    ("Dollar", "usd", "1.0", False, False),  # ISO lowercase
    ("Dollar", "US1", "1.0", False, False),  # Invalid ISO chars
    ("Dollar", "USD", "0", False, False),  # Exchange rate zero
    ("Dollar", "USD", "-1.5", False, False),  # Negative rate
])
def test_currency_create_schema(name, iso_code, exchange_rate, is_custom, valid):
    try:
        CurrencyCreate(
            name=name,
            iso_code=iso_code,
            exchange_rate=Decimal(exchange_rate),
            is_custom=is_custom
        )
        assert valid
    except ValidationError:
        assert not valid


# CurrencyUpdate Schema Tests
@pytest.mark.parametrize("update_data,valid", [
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
])
def test_currency_update_schema(update_data, valid):
    try:
        CurrencyUpdate(**update_data)
        assert valid
    except ValidationError:
        assert not valid


# CurrencyResponse Schema Test
def test_currency_response_schema():
    current = utcnow()

    test_data = {
        "id": 1,
        "user_id": 1,
        "name": "Test Currency",
        "iso_code": "TST",
        "exchange_rate": Decimal("1.00000000"),
        "is_custom": True,
        "updated_at": current
    }

    response = CurrencyResponse(**test_data)
    dumped = response.model_dump(mode='json')

    # Adjust the expected 'updated_at' to match the 'Z' notation
    expected_updated_at = current.isoformat().replace('+00:00', 'Z')

    assert dumped == {
        "id": 1,
        "user_id": 1,
        "name": "Test Currency",
        "iso_code": "TST",
        "exchange_rate": "1.00000000",
        "is_custom": True,
        "updated_at": expected_updated_at
    }

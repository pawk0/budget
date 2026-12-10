"""Validation the project defines itself, checked once on a representative schema.

Plain length and range limits on single fields (`Field(min_length=...)`) are Pydantic's job and are not repeated here
per schema; the API tests check that an invalid body is answered with 422.
"""

from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal
from typing import ClassVar

import pytest
from pydantic import ValidationError

from backend.app.schemas.currency import CurrencyCreate
from backend.app.schemas.liability import LiabilityUpdate
from backend.app.schemas.shop import ShopCreate, ShopUpdate
from backend.app.schemas.transfer import TransferCreate
from backend.app.schemas.user import UserCreate, UserUpdate


class TestUpdateSchemas:
    """PATCH bodies: a field may be left out, but not set to null unless it is nullable."""

    def test_omitted_fields_stay_unset(self):
        update = ShopUpdate.model_validate({"name": "Grocer"})
        assert update.model_dump(exclude_unset=True) == {"name": "Grocer"}

    def test_empty_body_is_valid(self):
        assert ShopUpdate.model_validate({}).model_dump(exclude_unset=True) == {}

    def test_null_is_refused_for_required_field(self):
        with pytest.raises(ValidationError, match="name can be omitted but cannot be set to null"):
            ShopUpdate.model_validate({"name": None})

    def test_null_is_allowed_for_nullable_field(self):
        assert LiabilityUpdate.model_validate({"product_id": None}).model_dump(exclude_unset=True) == {
            "product_id": None
        }

    def test_unknown_fields_are_ignored(self):
        assert ShopUpdate.model_validate({"unknown": None}).model_dump(exclude_unset=True) == {}

    def test_validates_from_another_model(self):
        assert ShopUpdate.model_validate(ShopUpdate.model_validate({"name": "Grocer"})).name == "Grocer"


class TestUtcDatetime:
    """Datetimes without an offset are taken as UTC; others keep their offset."""

    BODY: ClassVar[dict[str, str | int]] = {
        "from_account_id": 1,
        "to_account_id": 2,
        "amount_in_source_currency": "1",
        "amount_in_destination_currency": "1",
    }

    def transfer_date(self, value: str | datetime) -> datetime:
        return TransferCreate.model_validate({**self.BODY, "transfer_date": value}).transfer_date

    # The naive datetime is the point of the test.
    @pytest.mark.parametrize("value", ["2026-01-15T12:00:00", datetime(2026, 1, 15, 12)])  # noqa: DTZ001
    def test_naive_is_utc(self, value: str | datetime):
        assert self.transfer_date(value) == datetime(2026, 1, 15, 12, tzinfo=UTC)

    def test_offset_is_kept(self):
        value = self.transfer_date("2026-01-15T12:00:00+02:00")
        assert value.utcoffset() == timedelta(hours=2)
        assert value == datetime(2026, 1, 15, 10, tzinfo=UTC)

    def test_aware_datetime_passes_through(self):
        value = datetime(2026, 1, 15, 12, tzinfo=timezone(timedelta(hours=-5)))
        assert self.transfer_date(value) == value


class TestLogin:
    @pytest.mark.parametrize("login", ["John", "JOHN_DOE", "john_doe123"])
    def test_is_lowercased(self, login: str):
        assert UserCreate(login=login, password="password").login == login.lower()
        assert UserUpdate.model_validate({"login": login}).login == login.lower()

    @pytest.mark.parametrize("login", ["john@doe", "_john", "jo hn"])
    def test_letters_digits_and_inner_underscores_only(self, login: str):
        with pytest.raises(ValidationError):
            UserCreate(login=login, password="password")


class TestCurrency:
    @pytest.mark.parametrize("iso_code", ["EU", "EURO", "E1R"])
    def test_iso_code_is_three_letters(self, iso_code: str):
        with pytest.raises(ValidationError):
            CurrencyCreate(name="Euro", iso_code=iso_code)

    @pytest.mark.parametrize("iso_code", ["usd", "Usd", "USD"])
    def test_iso_code_is_upper_cased(self, iso_code: str):
        assert CurrencyCreate(name="US Dollar", iso_code=iso_code).iso_code == "USD"

    def test_rate_defaults_to_one(self):
        assert CurrencyCreate(name="Euro", iso_code="EUR").exchange_rate == Decimal(1)

    @pytest.mark.parametrize("rate", ["0", "-1", "1.123456789"])
    def test_rate_is_positive_with_up_to_8_decimals(self, rate: str):
        with pytest.raises(ValidationError):
            CurrencyCreate(name="Euro", iso_code="EUR", exchange_rate=rate)


def test_amounts_have_up_to_2_decimals():
    body = {**TestUtcDatetime.BODY, "transfer_date": "2026-01-15T12:00:00"}
    with pytest.raises(ValidationError):
        TransferCreate.model_validate({**body, "amount_in_source_currency": "1.001"})


def test_note_defaults_to_empty():
    assert ShopCreate(name="Grocer").note == ""

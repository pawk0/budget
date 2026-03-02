from datetime import datetime, timezone
from typing import Annotated
from pydantic import ConfigDict, Field, AwareDatetime, BeforeValidator

from . import BaseSchema, MONETARY_FIELD, BaseUpdateSchema, OptionalNotNull, datetime_utc_validator


class TransferBase(BaseSchema):
    from_account_id: int
    to_account_id: int
    amount_in_source_currency: MONETARY_FIELD
    amount_in_destination_currency: MONETARY_FIELD
    transfer_date: Annotated[AwareDatetime, BeforeValidator(datetime_utc_validator)]
    note: Annotated[str, Field(max_length=1000)] = ""


class TransferCreate(TransferBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "from_account_id": 1,
                "to_account_id": 2,
                "amount_in_source_currency": "1000.00",
                "amount_in_destination_currency": "230.00",
                "transfer_date": "2024-02-16T10:00:00Z",
                "note": "Transfer to EUR account"
            }
        }
    )


class TransferResponse(TransferBase):
    id: int
    user_id: int
    amount_in_user_currency: MONETARY_FIELD
    tag_ids: list[int]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "from_account_id": 1,
                "to_account_id": 2,
                "amount_in_source_currency": "1000.00",
                "amount_in_destination_currency": "230.00",
                "amount_in_user_currency": "1000.00",
                "transfer_date": "2024-02-16T10:00:00Z",
                "note": "Transfer to EUR account",
                "tag_ids": [1, 2, 3],
            }
        }
    )


class TransferUpdate(BaseUpdateSchema):
    from_account_id: OptionalNotNull[int]
    to_account_id: OptionalNotNull[int]
    amount_in_source_currency: OptionalNotNull[MONETARY_FIELD]
    amount_in_destination_currency: OptionalNotNull[MONETARY_FIELD]
    transfer_date: OptionalNotNull[Annotated[AwareDatetime, BeforeValidator(datetime_utc_validator)]]
    note: Annotated[OptionalNotNull[str], Field(max_length=1000)]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_in_source_currency": "1200.00",
                "amount_in_destination_currency": "276.00",
                "note": "Updated transfer amount"
            }
        }
    )

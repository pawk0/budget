from typing import Annotated

from pydantic import ConfigDict, Field

from .base import (
    MONETARY_FIELD,
    NOTE_FIELD,
    TAG_IDS_FIELD,
    UTC_DATETIME_FIELD,
    BaseSchema,
    BaseUpdateSchema,
    OptionalNotNull,
)
from .page import Page, TransactionListQuery


class TransferBase(BaseSchema):
    from_account_id: int
    to_account_id: int
    amount_in_source_currency: MONETARY_FIELD
    amount_in_destination_currency: MONETARY_FIELD
    transfer_date: UTC_DATETIME_FIELD
    note: NOTE_FIELD = ""


class TransferCreate(TransferBase):
    """A new transfer with any of its tags, which are stored with it or not at all."""

    tag_ids: TAG_IDS_FIELD = Field(default_factory=list)

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "from_account_id": 1,
                "to_account_id": 2,
                "amount_in_source_currency": "1000.00",
                "amount_in_destination_currency": "230.00",
                "transfer_date": "2024-02-16T10:00:00Z",
                "note": "Transfer to EUR account",
                "tag_ids": [1],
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
    """Changes to a transfer. `tag_ids`, if sent, replaces its tags as a whole."""

    from_account_id: OptionalNotNull[int] = None
    to_account_id: OptionalNotNull[int] = None
    amount_in_source_currency: OptionalNotNull[MONETARY_FIELD] = None
    amount_in_destination_currency: OptionalNotNull[MONETARY_FIELD] = None
    transfer_date: OptionalNotNull[UTC_DATETIME_FIELD] = None
    note: OptionalNotNull[NOTE_FIELD] = None
    tag_ids: OptionalNotNull[TAG_IDS_FIELD] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_in_source_currency": "1200.00",
                "amount_in_destination_currency": "276.00",
                "note": "Updated transfer amount",
                "tag_ids": [1],
            }
        }
    )


class TransferListQuery(TransactionListQuery):
    bank_account_id: Annotated[int | None, Field(description="Only transfers out of or into this account")] = None


class TransferPage(Page[TransferResponse]):
    pass

from datetime import datetime
from typing import Optional, Annotated
from pydantic import ConfigDict, Field

from . import BaseSchema, MONETARY_FIELD, OPTIONAL_MONETARY_FIELD


class TransferBase(BaseSchema):
    from_account_id: int
    to_account_id: int
    amount_in_source_currency: MONETARY_FIELD
    amount_in_destination_currency: MONETARY_FIELD
    transfer_date: datetime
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
                "note": "Transfer to EUR account"
            }
        }
    )


class TransferUpdate(BaseSchema):
    from_account_id: Optional[int] = None
    to_account_id: Optional[int] = None
    amount_in_source_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_destination_currency: OPTIONAL_MONETARY_FIELD = None
    transfer_date: Optional[datetime] = None
    note: Annotated[Optional[str], Field(max_length=1000)] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_in_source_currency": "1200.00",
                "amount_in_destination_currency": "276.00",
                "amount_in_user_currency": "1200.00",
                "note": "Updated transfer amount"
            }
        }
    )

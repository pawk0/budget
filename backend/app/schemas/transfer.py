from datetime import datetime
from typing import Optional
from pydantic import ConfigDict

from .base import BaseSchema
from .common import MONETARY_FIELD, OPTIONAL_MONETARY_FIELD

class TransferBase(BaseSchema):
    from_account_id: int
    to_account_id: int
    amount_from: MONETARY_FIELD
    amount_to: MONETARY_FIELD
    amount_user_base: MONETARY_FIELD
    transfer_date: datetime
    note: Optional[str] = None

class TransferCreate(TransferBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "from_account_id": 1,
                "to_account_id": 2,
                "amount_from": "1000.00",
                "amount_to": "230.00",
                "amount_user_base": "1000.00",
                "transfer_date": "2024-02-16T10:00:00Z",
                "note": "Transfer to EUR account"
            }
        }
    )

class TransferResponse(TransferBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "from_account_id": 1,
                "to_account_id": 2,
                "amount_from": "1000.00",
                "amount_to": "230.00",
                "amount_user_base": "1000.00",
                "transfer_date": "2024-02-16T10:00:00Z",
                "note": "Transfer to EUR account"
            }
        }
    )

class TransferUpdate(BaseSchema):
    from_account_id: Optional[int] = None
    to_account_id: Optional[int] = None
    amount_from: OPTIONAL_MONETARY_FIELD = None
    amount_to: OPTIONAL_MONETARY_FIELD = None
    amount_user_base: OPTIONAL_MONETARY_FIELD = None
    transfer_date: Optional[datetime] = None
    note: Optional[str] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_from": "1200.00",
                "amount_to": "276.00",
                "amount_user_base": "1200.00",
                "note": "Updated transfer amount"
            }
        }
    ) 
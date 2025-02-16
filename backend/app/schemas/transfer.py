from datetime import datetime
from typing import Optional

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
    pass

class TransferResponse(TransferBase):
    id: int
    user_id: int

class TransferUpdate(BaseSchema):
    from_account_id: Optional[int] = None
    to_account_id: Optional[int] = None
    amount_from: OPTIONAL_MONETARY_FIELD = None
    amount_to: OPTIONAL_MONETARY_FIELD = None
    amount_user_base: OPTIONAL_MONETARY_FIELD = None
    transfer_date: Optional[datetime] = None
    note: Optional[str] = None 
from datetime import datetime
from typing import Optional, Annotated, List
from pydantic import Field

from .base import BaseSchema
from .income import IncomeResponse
from .transfer import TransferResponse
from .expense import ExpenseResponse

# Tag Schemas
class TagBase(BaseSchema):
    name: Annotated[str, Field(min_length=1, max_length=30)]

class TagCreate(TagBase):
    pass

class TagResponse(TagBase):
    id: int
    user_id: int
    created_at: datetime

class TagUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=1, max_length=30)] = None

# Tag Association Base
class TagAssociationBase(BaseSchema):
    tag_id: int

# Income Tag Associations
class IncomeTagCreate(TagAssociationBase):
    income_id: int

class IncomeTagResponse(IncomeTagCreate):
    id: int
    income_id: int
    user_id: int
    tagged_at: datetime

# Transfer Tag Associations
class TransferTagCreate(TagAssociationBase):
    transfer_id: int

class TransferTagResponse(TransferTagCreate):
    id: int
    transfer_id: int
    user_id: int
    tagged_at: datetime

# Expense Tag Associations
class ExpenseTagCreate(TagAssociationBase):
    expense_id: int

class ExpenseTagResponse(ExpenseTagCreate):
    id: int
    expense_id: int
    user_id: int
    tagged_at: datetime

# Bulk Tag Operations
class BulkTagCreate(BaseSchema):
    tag_ids: List[int] = Field(description="List of tag IDs to associate")

class BulkIncomeTagCreate(BulkTagCreate):
    income_id: int = Field(description="Income to associate tags with")

class BulkTransferTagCreate(BulkTagCreate):
    transfer_id: int = Field(description="Transfer to associate tags with")

class BulkExpenseTagCreate(BulkTagCreate):
    expense_id: int = Field(description="Expense to associate tags with")

class TaggedTransactions(BaseSchema):
    incomes: List[IncomeResponse] = Field(default_factory=list)
    transfers: List[TransferResponse] = Field(default_factory=list)
    expenses: List[ExpenseResponse] = Field(default_factory=list) 
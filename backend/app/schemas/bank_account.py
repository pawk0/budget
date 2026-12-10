from datetime import datetime
from typing import Annotated

from pydantic import ConfigDict, Field

from ..enums import AccountKind, HistoryEntryKind
from .base import MONETARY_FIELD, NOTE_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull
from .page import DateRangeQuery, Page, SortedListQuery


class BankAccountBase(BaseSchema):
    bank_account_group_id: int
    currency_id: int
    name: Annotated[str, Field(min_length=3, max_length=50)]
    kind: AccountKind = AccountKind.OWN
    note: NOTE_FIELD = ""
    is_included_in_total: bool = True
    is_visible: bool = True


class BankAccountCreate(BankAccountBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_group_id": 1,
                "currency_id": 1,
                "name": "Savings Account",
                "kind": "own",
                "note": "Main savings account",
                "is_included_in_total": True,
                "is_visible": True,
            }
        }
    )


class BankAccountResponse(BankAccountBase):
    id: int
    user_id: int
    created_at: datetime
    balance: MONETARY_FIELD
    balance_in_user_currency: MONETARY_FIELD

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "bank_account_group_id": 1,
                "currency_id": 1,
                "name": "Savings Account",
                "kind": "own",
                "note": "Main savings account",
                "is_included_in_total": True,
                "is_visible": True,
                "created_at": "2024-02-16T10:00:00Z",
                "balance": "50.15",
                "balance_in_user_currency": "50.15",
            }
        }
    )


class BankAccountUpdate(BaseUpdateSchema):
    bank_account_group_id: OptionalNotNull[int] = None
    currency_id: OptionalNotNull[int] = None
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=50)] = None
    kind: OptionalNotNull[AccountKind] = None
    note: OptionalNotNull[NOTE_FIELD] = None

    is_included_in_total: OptionalNotNull[bool] = None
    is_visible: OptionalNotNull[bool] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Premium Savings Account",
                "note": "Upgraded savings account with better interest rate",
                "is_included_in_total": True,
            }
        }
    )


# Account history
class AccountHistoryQuery(SortedListQuery, DateRangeQuery):
    """A page of an account's history. The date range picks the entries shown; balances always count every entry
    before them, so they are the same on every page and with any range."""


class AccountHistoryEntry(BaseSchema):
    """One movement of money into or out of the account, in the account's currency."""

    kind: HistoryEntryKind
    id: Annotated[int, Field(description="The id of the income, expense or transfer")]
    date: datetime
    amount: Annotated[MONETARY_FIELD, Field(description="Into the account if positive, out of it if negative")]
    balance: Annotated[MONETARY_FIELD, Field(description="The account's balance after this entry")]
    note: str
    income_category_id: Annotated[int | None, Field(description="For an income")] = None
    shop_id: Annotated[int | None, Field(description="For an expense")] = None
    other_account_id: Annotated[int | None, Field(description="For a transfer: where it came from or went to")] = None


class AccountHistoryPage(Page[AccountHistoryEntry]):
    pass

"""Summaries: income against spending per month, spending broken down, and net worth.

Every amount is in the user's base currency, converted as each transaction's own `..._in_user_currency` field is.
"""

from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..enums import SpendingGroupBy
from ..utils import utcnow
from .base import MONETARY_FIELD, BaseSchema
from .page import DateRangeQuery

MAX_MONTHS = 120

YearMonth = Annotated[str, Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", examples=["2026-03"])]


def month_index(month: str) -> int:
    """Months since year 0 of a "YYYY-MM" month, so that months can be counted and compared."""
    year, number = month.split("-")
    return int(year) * 12 + int(number) - 1


def month_name(index: int) -> str:
    """The "YYYY-MM" month of a `month_index`."""
    year, number = divmod(index, 12)
    return f"{year:04d}-{number + 1:02d}"


class MonthlySummaryQuery(BaseModel):
    """A range of whole months in UTC; both ends are included. Without either end, the last 12 months to this one."""

    model_config = ConfigDict(extra="forbid")

    from_month: Annotated[YearMonth | None, Field(description="First month; defaults to 11 months before to_month")] = (
        None
    )
    to_month: Annotated[YearMonth | None, Field(description="Last month; defaults to the current month")] = None

    def month_indexes(self) -> range:
        """The `month_index` of each month in the range, oldest first, with the defaults filled in."""
        last = month_index(self.to_month) if self.to_month else month_index(utcnow().strftime("%Y-%m"))
        first = month_index(self.from_month) if self.from_month else last - 11
        return range(first, last + 1)

    @model_validator(mode="after")
    def check_month_range(self) -> Self:
        months = self.month_indexes()
        if not months:
            raise ValueError("from_month must not be after to_month")
        if len(months) > MAX_MONTHS:
            raise ValueError(f"A summary covers at most {MAX_MONTHS} months")
        return self


class Flows(BaseSchema):
    """What crossed the boundary of the user's own accounts (see AccountKind) in a period."""

    income: Annotated[MONETARY_FIELD, Field(description="Incomes received into own accounts")]
    spending: Annotated[
        MONETARY_FIELD,
        Field(
            description="Payments for expenses from own accounts, and installments paid from them into loan accounts"
        ),
    ]
    borrowed: Annotated[MONETARY_FIELD, Field(description="Loan payouts: transfers from loan accounts to own ones")]
    net: Annotated[MONETARY_FIELD, Field(description="Income minus spending; borrowed money is not income")]


class MonthFlows(Flows):
    month: YearMonth


class MonthlySummary(BaseSchema):
    months: Annotated[list[MonthFlows], Field(description="Every month of the range, oldest first, empty ones too")]
    total: Annotated[Flows, Field(description="The whole range")]


class SpendingQuery(DateRangeQuery):
    """The spending of a range of days (all of it without one), broken down by `group_by`."""

    group_by: SpendingGroupBy


class SpendingGroup(BaseSchema):
    id: int
    name: str
    amount: MONETARY_FIELD


class SpendingSummary(BaseSchema):
    """Spending, as in the monthly summary, broken down by shop, tag or product category.

    - shop: each expense's payments from own accounts count for its shop. `other` is installments.
    - tag: payments and installments count for each of their tags, so an amount with two tags is in two groups and
      the groups can add up to more than `total`. `other` is what has no tag.
    - product_category: each expense's payments from own accounts are shared out among its items' categories in
      proportion to the items' prices. `other` is installments and what was paid for expenses without items.

    For shop and product_category, the groups and `other` add up to `total`.
    """

    group_by: SpendingGroupBy
    groups: Annotated[list[SpendingGroup], Field(description="The groups with spending, largest first")]
    other: MONETARY_FIELD
    total: MONETARY_FIELD


class NetWorth(BaseSchema):
    """The balances of the accounts included in totals (`is_included_in_total`), at the latest exchange rates."""

    total: MONETARY_FIELD
    own_accounts: Annotated[MONETARY_FIELD, Field(description="What the user holds")]
    loan_accounts: Annotated[MONETARY_FIELD, Field(description="What the user owes, negative while something is")]

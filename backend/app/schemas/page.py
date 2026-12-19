"""Query parameters and responses of paged lists, and the date range they share with the summaries."""

from datetime import date
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..enums import SortOrder
from .base import BaseSchema

DEFAULT_PAGE_SIZE = 50
MAX_PAGE_SIZE = 500


class DateRangeQuery(BaseModel):
    """A range of whole days in UTC, the days exchange rates are looked up for; both ends are included.

    An unknown query parameter is refused, so a misspelt filter is not ignored.
    """

    model_config = ConfigDict(extra="forbid")

    date_from: Annotated[date | None, Field(description="Only rows on this day or later")] = None
    date_to: Annotated[date | None, Field(description="Only rows on this day or earlier")] = None

    @model_validator(mode="after")
    def check_date_range(self) -> Self:
        if self.date_from is not None and self.date_to is not None and self.date_from > self.date_to:
            raise ValueError("date_from must not be after date_to")
        return self


class ListQuery(BaseModel):
    """Query parameters of a paged list. An unknown parameter is refused, so a misspelt filter is not ignored."""

    model_config = ConfigDict(extra="forbid")

    limit: Annotated[int, Field(ge=1, le=MAX_PAGE_SIZE, description="How many rows to return at most")] = (
        DEFAULT_PAGE_SIZE
    )
    offset: Annotated[int, Field(ge=0, description="How many rows to skip, e.g. 50 for the second page of 50")] = 0


class SortedListQuery(ListQuery):
    """Query parameters of a paged list sorted by date, newest first unless `order` says otherwise."""

    order: Annotated[SortOrder, Field(description="Sort by date: newest first (desc) or oldest first (asc)")] = (
        SortOrder.DESC
    )


class TransactionListQuery(SortedListQuery, DateRangeQuery):
    """Query parameters of a list of dated, tagged transactions: incomes, expenses or transfers.

    Rows are sorted by date, then by id in the same order, so pages do not overlap.
    """

    tag_id: Annotated[int | None, Field(description="Only rows with this tag")] = None


class NameSearchQuery(BaseModel):
    """Query parameters of a list searched by name, for autocomplete: names that start with `q` come first.

    An unknown parameter is refused, so a misspelt one is not ignored.
    """

    model_config = ConfigDict(extra="forbid")

    q: Annotated[
        str | None, Field(min_length=1, max_length=100, description="Only rows whose name contains this, in any case")
    ] = None
    limit: Annotated[int | None, Field(ge=1, le=MAX_PAGE_SIZE, description="How many rows to return at most")] = None


class Page[T](BaseSchema):
    """One page of a list: its rows, and how many rows match in all."""

    items: list[T]
    total: Annotated[int, Field(description="How many rows match the filters, on all pages together")]
    limit: int
    offset: int

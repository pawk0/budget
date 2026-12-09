from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import (
    ColumnElement,
    ForeignKey,
    Numeric,
    ScalarSelect,
    String,
    UniqueConstraint,
    func,
    select,
    type_coerce,
)
from sqlalchemy.orm import Mapped, QueryableAttribute, mapped_column, relationship

from ..utils import utcnow
from .base import Base, IntPK, UserFK
from .user import User

if TYPE_CHECKING:
    from .currency import Currency

RATE_TYPE = Numeric(15, 8)


class RateSource(StrEnum):
    MANUAL = "manual"  # Entered by the user
    INITIAL = "initial"  # The rate a currency had when rate history was introduced
    DERIVED = "derived"  # Computed from other rates when the user changed their base currency


# The sources budget amounts are converted with. A rate series kept for another purpose gets a source not listed here.
BUDGET_RATE_SOURCES = (RateSource.MANUAL, RateSource.INITIAL, RateSource.DERIVED)


class ExchangeRate(Base):
    """One day's rate of a currency: `rate` units of `quote_currency` per 1 unit of `currency` (EURPLN = 4.3).

    Rates are kept per quote currency rather than relative to "the user's base", so a change of base currency adds
    rows instead of rewriting history. `source` tells rates of different origin apart; a later rate feed (e.g. an
    official table needed for tax) can store its own series next to the user's.
    """

    __tablename__ = "exchange_rates"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    currency_id: Mapped[int] = mapped_column(ForeignKey("currencies.id", ondelete="CASCADE"))
    quote_currency_id: Mapped[int] = mapped_column(ForeignKey("currencies.id", ondelete="CASCADE"))
    rate_date: Mapped[date] = mapped_column(doc="Day from which the rate applies, until the next one")
    rate: Mapped[Decimal] = mapped_column(RATE_TYPE, doc="Units of the quote currency per 1 unit of the currency")
    source: Mapped[str] = mapped_column(String(20), default=RateSource.MANUAL)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)

    __table_args__ = (
        UniqueConstraint(
            "currency_id", "quote_currency_id", "rate_date", "source", name="uq_exchange_rate_pair_date_source"
        ),
    )

    currency: Mapped[Currency] = relationship(foreign_keys=[currency_id])
    quote_currency: Mapped[Currency] = relationship(foreign_keys=[quote_currency_id])


def rate_to_base_on(
    currency_id: ColumnElement[int] | QueryableAttribute[int],
    user_id: ColumnElement[int] | QueryableAttribute[int],
    moment: ColumnElement[datetime] | QueryableAttribute[datetime],
) -> ColumnElement[Decimal | None]:
    """SQL for a `column_property`: the rate of `currency_id` in the user's base currency on the day of `moment`.

    That is the latest rate dated on or before that day; for a day before the first recorded rate, the first one.
    NULL when the currency has no rates in the base currency (then callers use the currency's latest rate).
    The day is taken in UTC.
    """
    day = func.date(moment)

    def first(*criteria: ColumnElement[bool], newest: bool) -> ScalarSelect[Decimal]:
        order = (
            (ExchangeRate.rate_date.desc(), ExchangeRate.id.desc())
            if newest
            else (ExchangeRate.rate_date, ExchangeRate.id)
        )
        return (
            select(ExchangeRate.rate)
            .join(User, User.base_currency_id == ExchangeRate.quote_currency_id)
            .where(
                User.id == user_id,
                ExchangeRate.currency_id == currency_id,
                ExchangeRate.source.in_(BUDGET_RATE_SOURCES),
                *criteria,
            )
            .order_by(*order)
            .limit(1)
            .correlate_except(ExchangeRate, User)
            .scalar_subquery()
        )

    return type_coerce(func.coalesce(first(ExchangeRate.rate_date <= day, newest=True), first(newest=False)), RATE_TYPE)

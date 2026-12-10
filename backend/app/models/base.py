from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING, Annotated, Any, ClassVar, override

from sqlalchemy import (
    Column,
    ColumnDefault,
    ColumnElement,
    DateTime,
    Dialect,
    ForeignKey,
    FromClause,
    Numeric,
    ScalarSelect,
    String,
    func,
    inspect,
    literal,
    select,
)
from sqlalchemy.orm import DeclarativeBase, QueryableAttribute, mapped_column
from sqlalchemy.types import TypeDecorator

if TYPE_CHECKING:
    from .currency import Currency
    from .tag import Tag
    from .user import User


class UTCDateTime(TypeDecorator[datetime]):
    """Timezone-aware datetime, stored in UTC.

    Naive datetimes are rejected on write. SQLite keeps no offset, so values read back are marked as UTC.
    """

    impl = DateTime
    cache_ok = True

    def __init__(self) -> None:
        super().__init__(timezone=True)

    @override
    def process_bind_param(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        if value is None:
            return None
        if value.utcoffset() is None:
            raise ValueError("Datetime values must have timezone information, e.g. datetime.now(UTC)")
        return value.astimezone(UTC)

    @override
    def process_result_value(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        if value is None:
            return None
        if value.utcoffset() is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)


class Base(DeclarativeBase):
    type_annotation_map: ClassVar[dict[Any, Any]] = {datetime: UTCDateTime()}

    def __init__(self, **kwargs: Any) -> None:
        """Keyword constructor that also fills Python-side column defaults.

        SQLAlchemy applies `default=` only at INSERT time; setting it here means a freshly built object already
        carries e.g. `note=""` or `created_at` before it is flushed.
        """
        cls = type(self)
        for key, column in inspect(cls).columns.items():
            if not isinstance(column, Column):  # SQL expressions such as column_property() have no default
                continue
            default = column.default
            if key in kwargs or not isinstance(default, ColumnDefault):
                continue
            if default.is_scalar:
                setattr(self, key, default.arg)
            elif default.is_callable:
                setattr(self, key, default.arg(None))

        for key, value in kwargs.items():
            if not hasattr(cls, key):
                raise TypeError(f"{key!r} is an invalid keyword argument for {cls.__name__}")
            setattr(self, key, value)


# Reusable column types, used as e.g. `id: Mapped[IntPK]`. Arguments of a `mapped_column()` on the right-hand side
# are merged into these, e.g. `amount: Mapped[Money] = mapped_column(doc="...")`.
IntPK = Annotated[int, mapped_column(primary_key=True)]
UserFK = Annotated[int, mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")]
Note = Annotated[str, mapped_column(String(1000), default="", doc="Additional notes")]
Money = Annotated[Decimal, mapped_column(Numeric(15, 2))]


def money_sum(
    amount: ColumnElement[Decimal] | QueryableAttribute[Decimal],
    *criteria: ColumnElement[bool],
    own_tables: tuple[Any, ...],
    select_from: FromClause | None = None,
) -> ScalarSelect[Decimal]:
    """Correlated subquery for a `column_property`: SUM(amount) over the rows matching `criteria`, 0.00 if none.

    `own_tables` are the tables the subquery reads from. They are never correlated to the outer query, so the sum
    stays right even when the outer query joins the same tables (e.g. loading a transfer with its accounts).
    """
    statement = select(func.coalesce(func.sum(amount), literal(Decimal("0.00"), Numeric(15, 2))))
    if select_from is not None:
        statement = statement.select_from(select_from)
    return statement.where(*criteria).correlate_except(*own_tables).scalar_subquery()


def round_money(value: Decimal) -> Decimal:
    """Round to whole cents, halves away from zero."""
    return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


def to_user_currency(amount: Decimal, currency: Currency, user: User, rate: Decimal | None) -> Decimal:
    """`amount`, given in `currency`, in the user's base currency at `rate` (base currency per 1 unit of `currency`).

    A transaction passes the rate of its day; what is held now, such as an account balance, the latest rate.
    Every currency other than the base one has a rate history, so a missing rate is a bug and raises.
    """
    if currency.id == user.base_currency_id:
        return amount
    if rate is None:
        raise ValueError(f"No exchange rate for {currency.iso_code} in the user's base currency")
    return round_money(amount * rate)


class Tagged:
    """Mixin for models with a `tags` relationship: adds the `tag_ids` the responses include."""

    if TYPE_CHECKING:
        tags: list[Tag]

    @property
    def tag_ids(self) -> list[int]:
        return [tag.id for tag in self.tags]

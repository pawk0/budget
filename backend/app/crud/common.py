"""Helpers shared by the CRUD modules.

Every user-owned model has `id` and `user_id` columns; the helpers rely on that.
"""

from collections import defaultdict
from collections.abc import Collection, Iterable, Mapping
from datetime import UTC, date, datetime, time, timedelta
from typing import Any

from pydantic import BaseModel
from sqlalchemy import ColumnElement, Select, asc, desc, func, or_, select
from sqlalchemy.orm import InstrumentedAttribute, Session
from sqlalchemy.sql.base import ExecutableOption

from ..enums import SortOrder
from ..exceptions import InvalidInputError, NotFoundError
from ..schemas.page import DateRangeQuery, NameSearchQuery, TransactionListQuery


def has_related(session: Session, relationship: InstrumentedAttribute[Collection[object]], parent_id: int) -> bool:
    """Whether the object with `parent_id` has any rows in `relationship`, e.g. `has_related(s, Shop.expenses, 1)`.

    Runs a single EXISTS query instead of loading the whole collection.
    """
    parent = relationship.class_
    return bool(session.scalar(select(relationship.any()).where(parent.id == parent_id)))


def _find_owned[M](
    session: Session, model: type[M], user_id: int, obj_id: int, options: tuple[ExecutableOption, ...] = ()
) -> M | None:
    columns: Any = model  # `M` is any user-owned model; its `id`/`user_id` columns aren't visible to the type checker
    statement = select(model).where(columns.user_id == user_id, columns.id == obj_id).options(*options)
    return session.scalars(statement).first()


def get_owned[M](
    session: Session, model: type[M], user_id: int, obj_id: int, message: str, *options: ExecutableOption
) -> M:
    """The `model` row with `obj_id` that belongs to the user; raises NotFoundError(`message`) otherwise.

    Use it for the object a request addresses. `options` are passed to the query, e.g. `undefer(...)`.
    """
    obj = _find_owned(session, model, user_id, obj_id, options)
    if obj is None:
        raise NotFoundError(message)
    return obj


def require_ref[M](session: Session, model: type[M], user_id: int, obj_id: int, label: str) -> M:
    """The `model` row with `obj_id` that belongs to the user; raises InvalidInputError("Invalid <label>") otherwise.

    Use it for an id the request body refers to, e.g. the shop of a new expense.
    """
    obj = _find_owned(session, model, user_id, obj_id)
    if obj is None:
        raise InvalidInputError(f"Invalid {label}")
    return obj


def require_refs(session: Session, model: type, user_id: int, obj_ids: Collection[int], label: str) -> None:
    """Raise InvalidInputError("Invalid <label>") unless every id in `obj_ids` is one of the user's `model` rows.

    `require_ref` for a list of ids in the request body, e.g. the products of a new expense's items, in one query.
    """
    if not obj_ids:
        return
    found = set(session.scalars(select(model.id).where(model.user_id == user_id, model.id.in_(obj_ids))))
    if not found.issuperset(obj_ids):
        raise InvalidInputError(f"Invalid {label}")


def ensure_unique(
    session: Session, model: type, user_id: int, message: str, *, exclude_id: int | None = None, **fields: Any
) -> None:
    """Raise InvalidInputError(`message`) if another of the user's `model` rows has all of `fields`' values.

    `exclude_id` leaves out the row being updated, e.g. `ensure_unique(s, Shop, 1, msg, exclude_id=5, name="Lidl")`.
    """
    statement = select(model.id).where(
        model.user_id == user_id, *(getattr(model, field) == value for field, value in fields.items())
    )
    if exclude_id is not None:
        statement = statement.where(model.id != exclude_id)
    if session.scalars(statement.limit(1)).first() is not None:
        raise InvalidInputError(message)


def apply_update(obj: object, update: BaseModel | Mapping[str, Any]) -> None:
    """Set the fields the client sent in a PATCH schema (or the keys of a dict) on `obj`."""
    values = update.model_dump(exclude_unset=True) if isinstance(update, BaseModel) else update
    for key, value in values.items():
        setattr(obj, key, value)


def updated_value(update: BaseModel, obj: object, field: str) -> Any:
    """The value `field` will have after the update: the one the client sent (even null), else the current one."""
    return getattr(update, field) if field in update.model_fields_set else getattr(obj, field)


def is_updating(update: BaseModel, *fields: str) -> bool:
    """Whether the client sent any of `fields` in the PATCH body."""
    return not update.model_fields_set.isdisjoint(fields)


def require_amount_on_currency_change(
    update: BaseModel, old_currency_id: int, new_currency_id: int, amount_field: str, what: str
) -> None:
    """Refuse a PATCH that moves an amount into another currency without sending the amount in that currency.

    A stored amount is only meaningful in its currency: e.g. moving an income to an account in another currency
    leaves `amount_in_bank_account_currency` in the old one unless the client sends the new value too. `what` names
    the change in the message, e.g. "the bank account".
    """
    if old_currency_id != new_currency_id and amount_field not in update.model_fields_set:
        raise InvalidInputError(f"Changing {what} to another currency requires a new {amount_field}")


def search_by_name[M](
    statement: Select[M],
    name: InstrumentedAttribute[str],
    query: NameSearchQuery,
    *also: InstrumentedAttribute[str | None],
) -> Select[M]:
    """`statement` narrowed to the rows whose `name` (or a column in `also`) contains `query.q`, in any case.

    Sorted by name, with names that start with `q` first, as an autocomplete offers them; `query.limit` rows at most.
    """
    if query.q is not None:
        statement = statement.where(
            or_(*(column.icontains(query.q, autoescape=True) for column in (name, *also)))
        ).order_by(name.istartswith(query.q, autoescape=True).desc())
    return statement.order_by(name, "id").limit(query.limit)


def validate_category_tree(
    session: Session,
    model: type,
    user_id: int,
    label: str,
    *,
    name: str | None = None,
    category_id: int | None = None,
    parent_id: int | None = None,
) -> None:
    """Checks for a hierarchical category (`id`, `user_id`, `name`, `parent_id`) being created or updated.

    `label` names the model in messages, e.g. "Income category". `category_id` is the category being updated (None
    when creating). Checks that the name is free, and that the parent exists and is not the category or a descendant.
    """
    if name is not None:
        ensure_unique(
            session, model, user_id, f"{label} with this name already exists", exclude_id=category_id, name=name
        )

    if parent_id is None:
        return
    if category_id is not None and parent_id == category_id:
        raise InvalidInputError(f"{label} cannot be its own parent")

    # One query for the user's whole tree, then walk up from the new parent in memory.
    rows = session.execute(select(model.id, model.parent_id).where(model.user_id == user_id))
    # Not dict(rows): a Result has keys(), so dict() would take it for a mapping.
    parents: dict[int, int | None] = dict(rows.all())
    if parent_id not in parents:
        raise NotFoundError(f"Parent {label.lower()} not found")

    if category_id is not None:
        ancestor: int | None = parent_id
        seen: set[int] = set()
        while ancestor is not None and ancestor not in seen:
            if ancestor == category_id:
                raise InvalidInputError("Cannot create a circular reference in subcategories")
            seen.add(ancestor)
            ancestor = parents.get(ancestor)


def category_subtree_ids(session: Session, model: type, user_id: int, category_id: int) -> set[int]:
    """`category_id` and the ids of every category below it among the user's hierarchical categories of `model`.

    An id that is not one of the user's categories comes back alone, and matches none of the user's rows.
    """
    children: defaultdict[int | None, set[int]] = defaultdict(set)
    for child_id, parent_id in session.execute(select(model.id, model.parent_id).where(model.user_id == user_id)):
        children[parent_id].add(child_id)
    found = {category_id}
    level = {category_id}
    while level:  # one level down at a time; leaving out what was found already ends it even on a cycle
        level = set().union(*(children[parent_id] for parent_id in level)) - found
        found |= level
    return found


def start_of_day(day: date) -> datetime:
    """Midnight in UTC at the start of `day`."""
    return datetime.combine(day, time.min, tzinfo=UTC)


def date_criteria(
    date_column: ColumnElement[datetime] | InstrumentedAttribute[datetime], query: DateRangeQuery
) -> list[ColumnElement[bool]]:
    """Criteria for rows whose `date_column` falls on a day of `query`'s range, as whole days in UTC."""
    criteria: list[ColumnElement[bool]] = []
    if query.date_from is not None:
        criteria.append(date_column >= start_of_day(query.date_from))
    if query.date_to is not None:
        criteria.append(date_column < start_of_day(query.date_to + timedelta(days=1)))
    return criteria


def list_transactions[M, P: BaseModel](
    session: Session,
    model: type[M],
    page: type[P],
    user_id: int,
    date_column: InstrumentedAttribute[datetime],
    query: TransactionListQuery,
    criteria: Iterable[ColumnElement[bool]] = (),
    options: Iterable[ExecutableOption] = (),
) -> P:
    """One `page` of the user's `model` rows (incomes, expenses or transfers) that match `query` and `criteria`.

    Applies what every transaction list shares: the user, the date range and tag of `query`, its sort by
    `date_column` (then by id, so that pages do not overlap) and its limit and offset. `criteria` are the model's
    own filters; `options` are loader options for the rows of the page, e.g. to eager-load what the response reads.
    """
    columns: Any = model  # `M` is any user-owned model with tags; its columns aren't visible to the type checker
    where = [columns.user_id == user_id, *date_criteria(date_column, query), *criteria]
    if query.tag_id is not None:
        where.append(columns.tags.any(id=query.tag_id))

    total = session.scalar(select(func.count()).select_from(model).where(*where)) or 0
    direction = asc if query.order is SortOrder.ASC else desc
    statement = (
        select(model)
        .where(*where)
        .order_by(direction(date_column), direction(columns.id))
        .limit(query.limit)
        .offset(query.offset)
        .options(*options)
    )
    items = session.scalars(statement).all()
    return page.model_validate(
        {"items": items, "total": total, "limit": query.limit, "offset": query.offset}, from_attributes=True
    )

"""Tags attached to incomes, transfers and expenses.

Each kind of link is a table of (`<label>_id`, `tag_id`) pairs. `_TagLinks` holds the queries once, and the public
functions (`get_income_tag`, `add_expense_tag`, ...) are its bound methods for each kind.
"""

from collections.abc import Collection, Sequence
from typing import Any

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from ..exceptions import InvalidInputError, NotFoundError
from ..models.expense import Expense
from ..models.income import Income
from ..models.tag import ExpenseTag, IncomeTag, Tag, TransferTag
from ..models.transfer import Transfer
from .common import require_ref


def owned_tags(session: Session, user_id: int, tag_ids: Collection[int]) -> list[Tag]:
    """The user's tags with `tag_ids`, for a new income, expense or transfer; InvalidInputError if any is not one."""
    if not tag_ids:
        return []
    tags = list(session.scalars(select(Tag).where(Tag.user_id == user_id, Tag.id.in_(tag_ids))))
    if len(tags) < len(set(tag_ids)):
        raise InvalidInputError("Invalid tag")
    return tags


class _TagLinks[A]:
    def __init__(self, parent: type[Any], link: type[A], label: str) -> None:
        """`label` is the parent's name in messages and in the link table's foreign key, e.g. "income"."""
        self.parent = parent
        self.link = link
        self.label = label
        self._link: Any = link  # untyped alias for column access
        self._parent_fk = getattr(link, f"{label}_id")

    def _statement(self, user_id: int, parent_id: int) -> Select[A]:
        """Links of the user's parent `parent_id`, to the user's tags."""
        return (
            select(self.link)
            .join(self.parent, self._parent_fk == self.parent.id)
            .join(Tag, self._link.tag_id == Tag.id)
            .where(self._parent_fk == parent_id, self.parent.user_id == user_id, Tag.user_id == user_id)
        )

    def get(self, session: Session, user_id: int, parent_id: int, tag_id: int, raise_error: bool = True) -> A | None:
        """The link between the parent and the tag; None, or NotFoundError if `raise_error`, when there is none."""
        link = session.scalars(self._statement(user_id, parent_id).where(self._link.tag_id == tag_id)).first()
        if link is None and raise_error:
            raise NotFoundError("Tag association not found")
        return link

    def get_all(self, session: Session, user_id: int, parent_id: int) -> Sequence[A]:
        """All tag links of the parent."""
        return session.scalars(self._statement(user_id, parent_id)).all()

    def add(self, session: Session, user_id: int, parent_id: int, tag_id: int) -> A:
        """Attach the tag to the parent; both must belong to the user, and must not be linked already."""
        require_ref(session, self.parent, user_id, parent_id, self.label)
        require_ref(session, Tag, user_id, tag_id, "tag")
        if self.get(session, user_id, parent_id, tag_id, raise_error=False) is not None:
            raise InvalidInputError(f"Tag is already associated with this {self.label}")

        link = self.link(**{f"{self.label}_id": parent_id, "tag_id": tag_id})
        session.add(link)
        return link

    def remove(self, session: Session, user_id: int, parent_id: int, tag_id: int) -> None:
        """Detach the tag from the parent."""
        link = self.get(session, user_id, parent_id, tag_id, raise_error=False)
        if link is None:
            raise NotFoundError(f"Tag is not associated with this {self.label}")
        session.delete(link)


_income_tags = _TagLinks(Income, IncomeTag, "income")
get_income_tag = _income_tags.get
get_income_tags = _income_tags.get_all
add_income_tag = _income_tags.add
remove_income_tag = _income_tags.remove

_transfer_tags = _TagLinks(Transfer, TransferTag, "transfer")
get_transfer_tag = _transfer_tags.get
get_transfer_tags = _transfer_tags.get_all
add_transfer_tag = _transfer_tags.add
remove_transfer_tag = _transfer_tags.remove

_expense_tags = _TagLinks(Expense, ExpenseTag, "expense")
get_expense_tag = _expense_tags.get
get_expense_tags = _expense_tags.get_all
add_expense_tag = _expense_tags.add
remove_expense_tag = _expense_tags.remove

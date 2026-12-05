from sqlalchemy import select
from sqlalchemy.orm import InstrumentedAttribute, Session


def has_related(session: Session, relationship: InstrumentedAttribute, parent_id: int) -> bool:
    """Whether the object with `parent_id` has any rows in `relationship`, e.g. `has_related(s, Shop.expenses, 1)`.

    Runs a single EXISTS query instead of loading the whole collection.
    """
    parent = relationship.class_
    return bool(session.scalar(select(relationship.any()).where(parent.id == parent_id)))

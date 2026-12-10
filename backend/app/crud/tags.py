from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..models.tag import Tag
from ..schemas.tag import TagCreate, TagUpdate
from .common import apply_update, ensure_unique, get_owned

DUPLICATE_NAME = "Tag with this name already exists"


def get_tag(session: Session, user_id: int, tag_id: int) -> Tag:
    """Get a specific tag by ID for a user."""
    return get_owned(session, Tag, user_id, tag_id, "Tag not found")


def get_tags(session: Session, user_id: int) -> Sequence[Tag]:
    """Get all tags for a user."""
    # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
    statement = (
        select(Tag)
        .where(Tag.user_id == user_id)
        .options(
            selectinload(Tag.incomes),
            selectinload(Tag.expenses),
            selectinload(Tag.transfers),
        )
    )
    return session.scalars(statement).all()


def create_tag(session: Session, user_id: int, tag: TagCreate) -> Tag:
    """Create a new tag for a user."""
    ensure_unique(session, Tag, user_id, DUPLICATE_NAME, name=tag.name)

    db_tag = Tag(user_id=user_id, **tag.model_dump())
    session.add(db_tag)
    return db_tag


def update_tag(session: Session, user_id: int, tag_id: int, tag_update: TagUpdate) -> Tag:
    """Update a tag."""
    db_tag = get_tag(session, user_id, tag_id)

    if tag_update.name is not None:
        ensure_unique(session, Tag, user_id, DUPLICATE_NAME, exclude_id=tag_id, name=tag_update.name)

    apply_update(db_tag, tag_update)
    return db_tag


def delete_tag(session: Session, user_id: int, tag_id: int) -> None:
    """Delete a tag.

    This will automatically delete all tag associations:
    - Income tags
    - Transfer tags
    - Expense tags
    """
    db_tag = get_tag(session, user_id, tag_id)
    session.delete(db_tag)

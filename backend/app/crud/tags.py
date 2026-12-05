from collections.abc import Sequence

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..models import Tag
from ..schemas import TagCreate, TagUpdate


def get_tag(session: Session, user_id: int, tag_id: int) -> Tag:
    """Get a specific tag by ID for a user."""
    statement = select(Tag).where(Tag.user_id == user_id, Tag.id == tag_id)
    tag = session.scalars(statement).first()

    if not tag:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tag not found")
    return tag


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
    tags = session.scalars(statement).all()
    return tags


def create_tag(session: Session, user_id: int, tag: TagCreate) -> Tag:
    """Create a new tag for a user."""

    # Check if tag with same name exists
    statement = select(Tag).where(Tag.user_id == user_id, Tag.name == tag.name)
    existing = session.scalars(statement).first()

    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tag with this name already exists")

    db_tag = Tag(user_id=user_id, name=tag.name, note=tag.note)
    session.add(db_tag)
    return db_tag


def update_tag(session: Session, user_id: int, tag_id: int, tag_update: TagUpdate) -> Tag:
    """Update a tag."""

    # Get the database model
    db_tag = get_tag(session, user_id, tag_id)

    if not db_tag:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tag not found")

    # Check if update would create a duplicate name
    if tag_update.name:
        statement_existing = select(Tag).where(Tag.user_id == user_id, Tag.id != tag_id, Tag.name == tag_update.name)
        existing = session.scalars(statement_existing).first()

        if existing:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tag with this name already exists")

    # Update fields
    update_data = tag_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_tag, key, value)

    session.add(db_tag)
    return db_tag


def delete_tag(session: Session, user_id: int, tag_id: int):
    """Delete a tag.

    This will automatically delete all tag associations:
    - Income tags
    - Transfer tags
    - Expense tags
    """
    db_tag = get_tag(session, user_id, tag_id)
    session.delete(db_tag)

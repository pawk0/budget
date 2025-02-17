from typing import List
from sqlmodel import Session, select
from fastapi import HTTPException, status
from ..models.models import Tag
from ..schemas import TagCreate, TagResponse, TagUpdate

def get_tag(session: Session, user_id: int, tag_id: int) -> TagResponse:
    """Get a specific tag by ID for a user."""
    tag = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.id == tag_id
        )
    ).first()
    
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )
    return TagResponse.model_validate(tag)

def get_tags(session: Session, user_id: int) -> List[TagResponse]:
    """Get all tags for a user."""
    tags = session.exec(
        select(Tag).where(Tag.user_id == user_id)
    ).all()
    return [TagResponse.model_validate(tag) for tag in tags]

def create_tag(
    session: Session,
    user_id: int,
    tag: TagCreate
) -> TagResponse:
    """Create a new tag for a user."""
    # Check if tag with same name exists
    existing = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.name == tag.name
        )
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tag with this name already exists"
        )
    
    db_tag = Tag(
        user_id=user_id,
        name=tag.name
    )
    session.add(db_tag)
    session.commit()
    session.refresh(db_tag)
    return TagResponse.model_validate(db_tag)

def update_tag(
    session: Session,
    user_id: int,
    tag_id: int,
    tag_update: TagUpdate
) -> TagResponse:
    """Update a tag."""
    # Get the database model
    db_tag = session.exec(
        select(Tag).where(
            Tag.user_id == user_id,
            Tag.id == tag_id
        )
    ).first()
    
    if not db_tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tag not found"
        )
    
    # Check if update would create a duplicate name
    if tag_update.name:
        existing = session.exec(
            select(Tag).where(
                Tag.user_id == user_id,
                Tag.id != tag_id,
                Tag.name == tag_update.name
            )
        ).first()
        
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tag with this name already exists"
            )
    
    # Update fields
    update_data = tag_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_tag, key, value)
    
    session.add(db_tag)
    session.commit()
    session.refresh(db_tag)
    return TagResponse.model_validate(db_tag)

def delete_tag(session: Session, user_id: int, tag_id: int) -> None:
    """Delete a tag.
    
    This will automatically delete all tag associations:
    - Income tags
    - Transfer tags
    - Expense tags
    """
    db_tag = get_tag(session, user_id, tag_id)
    session.delete(db_tag)
    session.commit() 
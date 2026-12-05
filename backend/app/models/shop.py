from typing import TYPE_CHECKING, Optional

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from .expense import Expense
    from .user import User

class Shop(SQLModel, table=True):
    __tablename__ = "shops"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=50, nullable=False, description="Shop name")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_shop_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="shops")
    expenses: list["Expense"] = Relationship(
        back_populates="shop", passive_deletes="all"
    )

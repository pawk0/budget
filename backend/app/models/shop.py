from typing import TYPE_CHECKING

from sqlalchemy import String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, IntPK, Note, UserFK

if TYPE_CHECKING:
    from .expense import Expense
    from .user import User


class Shop(Base):
    __tablename__ = "shops"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    name: Mapped[str] = mapped_column(String(50), doc="Shop name")
    note: Mapped[Note]

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_shop_user_name"),)

    # Relationships:
    user: Mapped[User] = relationship(back_populates="shops")
    expenses: Mapped[list[Expense]] = relationship(back_populates="shop", passive_deletes="all")

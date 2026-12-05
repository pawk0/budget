from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base

if TYPE_CHECKING:
    from .expense import Expense
    from .income import Income
    from .transfer import Transfer
    from .user import User


class IncomeTag(Base):
    __tablename__ = "income_tags"
    income_id: Mapped[int] = mapped_column(ForeignKey("incomes.id"), primary_key=True, doc="Reference to the income")
    tag_id: Mapped[int] = mapped_column(ForeignKey("tags.id"), primary_key=True, doc="Reference to the tag")

    __table_args__ = (UniqueConstraint("income_id", "tag_id", name="uq_income_tag_incomeid_tagid"),)


class TransferTag(Base):
    __tablename__ = "transfer_tags"
    transfer_id: Mapped[int] = mapped_column(
        ForeignKey("transfers.id"), primary_key=True, doc="Reference to the transfer"
    )
    tag_id: Mapped[int] = mapped_column(ForeignKey("tags.id"), primary_key=True, doc="Reference to the tag")

    __table_args__ = (UniqueConstraint("transfer_id", "tag_id", name="uq_transfer_tag_transferid_tagid"),)


class ExpenseTag(Base):
    __tablename__ = "expense_tags"
    expense_id: Mapped[int] = mapped_column(ForeignKey("expenses.id"), primary_key=True, doc="Reference to the expense")
    tag_id: Mapped[int] = mapped_column(ForeignKey("tags.id"), primary_key=True, doc="Reference to the tag")

    __table_args__ = (UniqueConstraint("expense_id", "tag_id", name="uq_expense_tag_expenseid_tagid"),)


class Tag(Base):
    __tablename__ = "tags"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    name: Mapped[str] = mapped_column(String(30), doc="Tag name (e.g., 'Groceries', 'Tax')")
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_tag_user_name"),)

    # Relationships
    user: Mapped[User] = relationship(back_populates="tags")
    incomes: Mapped[list[Income]] = relationship(back_populates="tags", secondary="income_tags")
    transfers: Mapped[list[Transfer]] = relationship(back_populates="tags", secondary="transfer_tags")
    expenses: Mapped[list[Expense]] = relationship(back_populates="tags", secondary="expense_tags")

    @property
    def income_ids(self) -> list[int]:
        return [i.id for i in self.incomes]

    @property
    def expense_ids(self) -> list[int]:
        return [i.id for i in self.expenses]

    @property
    def transfer_ids(self) -> list[int]:
        return [i.id for i in self.transfers]

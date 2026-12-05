from typing import TYPE_CHECKING, Optional

from pydantic import computed_field
from sqlalchemy import UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from .expense import Expense
    from .income import Income
    from .transfer import Transfer
    from .user import User

class IncomeTag(SQLModel, table=True):
    __tablename__ = "income_tags"
    income_id: Optional[int] = Field(
        default=None, primary_key=True, foreign_key="incomes.id",
        description="Reference to the income"
    )
    tag_id: Optional[int] = Field(
        default=None, primary_key=True, foreign_key="tags.id",
        description="Reference to the tag"
    )

    __table_args__ = (
        UniqueConstraint("income_id", "tag_id", name="uq_income_tag_incomeid_tagid"),
    )


class TransferTag(SQLModel, table=True):
    __tablename__ = "transfer_tags"
    transfer_id: Optional[int] = Field(
        default=None, primary_key=True, foreign_key="transfers.id",
        description="Reference to the transfer"
    )
    tag_id: Optional[int] = Field(
        default=None, primary_key=True, foreign_key="tags.id",
        description="Reference to the tag"
    )

    __table_args__ = (
        UniqueConstraint("transfer_id", "tag_id", name="uq_transfer_tag_transferid_tagid"),
    )


class ExpenseTag(SQLModel, table=True):
    __tablename__ = "expense_tags"
    expense_id: Optional[int] = Field(
        default=None, primary_key=True, foreign_key="expenses.id",
        description="Reference to the expense"
    )
    tag_id: Optional[int] = Field(
        default=None, primary_key=True, foreign_key="tags.id",
        description="Reference to the tag"
    )

    __table_args__ = (
        UniqueConstraint("expense_id", "tag_id", name="uq_expense_tag_expenseid_tagid"),
    )


class Tag(SQLModel, table=True):
    __tablename__ = "tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=1, max_length=30, nullable=False, description="Tag name (e.g., 'Groceries', 'Tax')")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_tag_user_name"),
    )

    # Relationships
    user: "User" = Relationship(back_populates="tags")
    incomes: list["Income"] = Relationship(back_populates="tags", link_model=IncomeTag)
    transfers: list["Transfer"] = Relationship(back_populates="tags", link_model=TransferTag)
    expenses: list["Expense"] = Relationship(back_populates="tags", link_model=ExpenseTag)

    @computed_field
    @property
    def income_ids(self) -> list[int]:
        return [i.id for i in self.incomes]

    @computed_field
    @property
    def expense_ids(self) -> list[int]:
        return [i.id for i in self.expenses]

    @computed_field
    @property
    def transfer_ids(self) -> list[int]:
        return [i.id for i in self.transfers]

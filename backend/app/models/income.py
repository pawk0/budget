from typing import Optional, TYPE_CHECKING
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from pydantic import computed_field

from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import UniqueConstraint

from ..utils import utcnow
from .tag import IncomeTag

if TYPE_CHECKING:
    from .user import User
    from .currency import Currency
    from .bank_account import BankAccount
    from .tag import Tag
    from .liability import Liability


class IncomeCategory(SQLModel, table=True):
    __tablename__ = "income_categories"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Category name (e.g., Salary, Gift)")
    parent_id: Optional[int] = Field(default=None, foreign_key="income_categories.id", ondelete="RESTRICT", description="Parent category")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_income_category_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="income_categories")
    incomes: list["Income"] = Relationship(
        back_populates="income_category", passive_deletes="all")
    parent: Optional["IncomeCategory"] = Relationship(back_populates="subcategories", sa_relationship_kwargs={"remote_side": "IncomeCategory.id"})
    subcategories: list["IncomeCategory"] = Relationship(back_populates="parent")


class Income(SQLModel, table=True):
    __tablename__ = "incomes"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    bank_account_id: int = Field(foreign_key="bank_accounts.id", nullable=False, ondelete="RESTRICT",
                                 description="Bank account credited for the income")
    income_category_id: int = Field(foreign_key="income_categories.id", nullable=False, ondelete="RESTRICT",
                                    description="Income category")
    transaction_currency_id: int = Field(foreign_key="currencies.id", nullable=False, ondelete="RESTRICT",
                                         description="Currency of the income")
    amount_in_transaction_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                    description="Income amount in currency of the income")
    amount_in_bank_account_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                     description="Income amount in bank account currency")
    income_date: datetime = Field(default_factory=utcnow, nullable=False,
                                  description="Date the income was received")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    # Relationships:
    user: "User" = Relationship(back_populates="incomes")
    bank_account: "BankAccount" = Relationship(back_populates="incomes")
    income_category: "IncomeCategory" = Relationship(back_populates="incomes")
    transaction_currency: "Currency" = Relationship(back_populates="incomes")
    tags: list["Tag"] = Relationship(back_populates="incomes", link_model=IncomeTag)

    liability_id: Optional[int] = Field(
        default=None, foreign_key="liabilities.id", nullable=True, ondelete="SET NULL",
        description="Links this income (disbursement) to a liability"
    )
    liability: Optional["Liability"] = Relationship(back_populates="incomes")

    @computed_field
    @property
    def amount_in_user_currency(self) -> Decimal:  # Total amount in user's base currency (e.g., PLN)
        if self.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        if self.bank_account.currency_id == self.user.base_currency_id:
            return self.amount_in_bank_account_currency

        value = self.amount_in_transaction_currency / self.transaction_currency.exchange_rate  # amount / EURPLN rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def tag_ids(self) -> list[int]:
        return [i.id for i in self.tags]

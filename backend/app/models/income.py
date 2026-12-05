from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..utils import utcnow
from .base import Base

if TYPE_CHECKING:
    from .bank_account import BankAccount
    from .currency import Currency
    from .liability import Liability
    from .tag import Tag
    from .user import User


class IncomeCategory(Base):
    __tablename__ = "income_categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    name: Mapped[str] = mapped_column(String(30), doc="Category name (e.g., Salary, Gift)")
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("income_categories.id", ondelete="RESTRICT"), doc="Parent category"
    )
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_income_category_user_name"),)

    # Relationships:
    user: Mapped[User] = relationship(back_populates="income_categories")
    incomes: Mapped[list[Income]] = relationship(back_populates="income_category", passive_deletes="all")
    parent: Mapped[IncomeCategory | None] = relationship(
        back_populates="subcategories", remote_side="IncomeCategory.id"
    )
    subcategories: Mapped[list[IncomeCategory]] = relationship(back_populates="parent")


class Income(Base):
    __tablename__ = "incomes"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    bank_account_id: Mapped[int] = mapped_column(
        ForeignKey("bank_accounts.id", ondelete="RESTRICT"), doc="Bank account credited for the income"
    )
    income_category_id: Mapped[int] = mapped_column(
        ForeignKey("income_categories.id", ondelete="RESTRICT"), doc="Income category"
    )
    transaction_currency_id: Mapped[int] = mapped_column(
        ForeignKey("currencies.id", ondelete="RESTRICT"), doc="Currency of the income"
    )
    amount_in_transaction_currency: Mapped[Decimal] = mapped_column(
        Numeric(15, 2), doc="Income amount in currency of the income"
    )
    amount_in_bank_account_currency: Mapped[Decimal] = mapped_column(
        Numeric(15, 2), doc="Income amount in bank account currency"
    )
    income_date: Mapped[datetime] = mapped_column(default=utcnow, doc="Date the income was received")
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")
    liability_id: Mapped[int | None] = mapped_column(
        ForeignKey("liabilities.id", ondelete="SET NULL"),
        doc="Links this income (disbursement) to a liability",
    )

    # Relationships:
    user: Mapped[User] = relationship(back_populates="incomes")
    bank_account: Mapped[BankAccount] = relationship(back_populates="incomes")
    income_category: Mapped[IncomeCategory] = relationship(back_populates="incomes")
    transaction_currency: Mapped[Currency] = relationship(back_populates="incomes")
    tags: Mapped[list[Tag]] = relationship(back_populates="incomes", secondary="income_tags")
    liability: Mapped[Liability | None] = relationship(back_populates="incomes")

    @property
    def amount_in_user_currency(self) -> Decimal:  # Total amount in user's base currency (e.g., PLN)
        if self.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        if self.bank_account.currency_id == self.user.base_currency_id:
            return self.amount_in_bank_account_currency

        value = self.amount_in_transaction_currency / self.transaction_currency.exchange_rate  # amount / EURPLN rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def tag_ids(self) -> list[int]:
        return [i.id for i in self.tags]

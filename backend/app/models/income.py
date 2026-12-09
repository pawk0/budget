from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from ..utils import utcnow
from .base import Base, IntPK, Money, Note, Tagged, UserFK, to_user_currency
from .exchange_rate import rate_to_base_on

if TYPE_CHECKING:
    from .bank_account import BankAccount
    from .currency import Currency
    from .liability import Liability
    from .tag import Tag
    from .user import User


class IncomeCategory(Base):
    __tablename__ = "income_categories"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    name: Mapped[str] = mapped_column(String(30), doc="Category name (e.g., Salary, Gift)")
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("income_categories.id", ondelete="RESTRICT"), doc="Parent category"
    )
    note: Mapped[Note]

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_income_category_user_name"),)

    # Relationships:
    user: Mapped[User] = relationship(back_populates="income_categories")
    incomes: Mapped[list[Income]] = relationship(back_populates="income_category", passive_deletes="all")
    parent: Mapped[IncomeCategory | None] = relationship(
        back_populates="subcategories", remote_side="IncomeCategory.id"
    )
    subcategories: Mapped[list[IncomeCategory]] = relationship(back_populates="parent")


class Income(Tagged, Base):
    __tablename__ = "incomes"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    bank_account_id: Mapped[int] = mapped_column(
        ForeignKey("bank_accounts.id", ondelete="RESTRICT"), doc="Bank account credited for the income"
    )
    income_category_id: Mapped[int] = mapped_column(
        ForeignKey("income_categories.id", ondelete="RESTRICT"), doc="Income category"
    )
    transaction_currency_id: Mapped[int] = mapped_column(
        ForeignKey("currencies.id", ondelete="RESTRICT"), doc="Currency of the income"
    )
    amount_in_transaction_currency: Mapped[Money] = mapped_column(doc="Income amount in currency of the income")
    amount_in_bank_account_currency: Mapped[Money] = mapped_column(doc="Income amount in bank account currency")
    income_date: Mapped[datetime] = mapped_column(default=utcnow, doc="Date the income was received")
    note: Mapped[Note]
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

    if TYPE_CHECKING:
        # The transaction currency's rate in the user's base currency on the income date (None for the base currency).
        # Computed in SQL; see the column_property assigned below the class.
        rate_to_base: Mapped[Decimal | None]

    @property
    def amount_in_user_currency(self) -> Decimal:  # Total amount in user's base currency (e.g., PLN)
        base_currency_id = self.user.base_currency_id
        # Foreign money received into a base-currency account: the credited amount is the actual value.
        if self.transaction_currency_id != base_currency_id and self.bank_account.currency_id == base_currency_id:
            return self.amount_in_bank_account_currency
        return to_user_currency(
            self.amount_in_transaction_currency, self.transaction_currency, self.user, self.rate_to_base
        )


Income.rate_to_base = column_property(
    rate_to_base_on(Income.transaction_currency_id, Income.user_id, Income.income_date)
)

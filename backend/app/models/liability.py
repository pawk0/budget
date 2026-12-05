from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, column_property, join, mapped_column, relationship

from ..utils import utcnow
from .base import Base, IntPK, Money, Note, UserFK, money_sum
from .expense import Expense, ExpensePaymentSplit
from .income import Income

if TYPE_CHECKING:
    from .currency import Currency
    from .product import Product
    from .user import User


class LiabilityCategory(Base):
    __tablename__ = "liability_categories"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    name: Mapped[str] = mapped_column(String(30))  # e.g. "Hire Purchase", "Cash Loan"
    note: Mapped[Note]

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_liability_category_user_name"),)

    user: Mapped[User] = relationship(back_populates="liability_categories")
    liabilities: Mapped[list[Liability]] = relationship(back_populates="liability_category", passive_deletes="all")


class Liability(Base):
    __tablename__ = "liabilities"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    liability_category_id: Mapped[int] = mapped_column(ForeignKey("liability_categories.id", ondelete="RESTRICT"))
    transaction_currency_id: Mapped[int] = mapped_column(ForeignKey("currencies.id", ondelete="RESTRICT"))
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(100))  # e.g. "iPhone 15 Pro - MediaExpert HP"
    principal_amount: Mapped[Money] = mapped_column(doc="Original borrowed/financed amount, excluding interest")
    liability_date: Mapped[datetime] = mapped_column(default=utcnow)
    note: Mapped[Note]

    # Relationships
    user: Mapped[User] = relationship(back_populates="liabilities")
    liability_category: Mapped[LiabilityCategory] = relationship(back_populates="liabilities")
    transaction_currency: Mapped[Currency] = relationship(back_populates="liabilities")
    product: Mapped[Product | None] = relationship(back_populates="liabilities")
    expenses: Mapped[list[Expense]] = relationship(back_populates="liability", passive_deletes="all")
    incomes: Mapped[list[Income]] = relationship(back_populates="liability", passive_deletes="all")

    if TYPE_CHECKING:
        # Computed in SQL; see the column_property assignments below the class.
        total_disbursed: Mapped[Decimal]
        total_repaid: Mapped[Decimal]

    @property
    def total_interest(self) -> Decimal:
        """Total paid minus principal — i.e. the cost of borrowing."""
        return (self.total_repaid - self.principal_amount).quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def remaining_balance(self) -> Decimal:
        return (self.principal_amount - self.total_repaid).quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def is_settled(self) -> bool:
        return self.remaining_balance <= Decimal("0.00")


# Deferred, so they are computed only when read, or in the main query when it asks for them with `undefer(...)`.
Liability.total_disbursed = column_property(
    # Total cash received against this liability (relevant for cash loans).
    money_sum(Income.amount_in_transaction_currency, Income.liability_id == Liability.id, own_tables=(Income,)),
    deferred=True,
)
Liability.total_repaid = column_property(
    # Sum of the payments of all linked expenses (installments / repayments).
    money_sum(
        ExpensePaymentSplit.amount_in_transaction_currency,
        Expense.liability_id == Liability.id,
        select_from=join(ExpensePaymentSplit, Expense),
        own_tables=(ExpensePaymentSplit, Expense),
    ),
    deferred=True,
)

from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..utils import utcnow
from .base import Base

if TYPE_CHECKING:
    from .currency import Currency
    from .expense import Expense
    from .income import Income
    from .product import Product
    from .user import User


class LiabilityCategory(Base):
    __tablename__ = "liability_categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(30))  # e.g. "Hire Purchase", "Cash Loan"
    note: Mapped[str] = mapped_column(String(1000), default="")

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_liability_category_user_name"),)

    user: Mapped[User] = relationship(back_populates="liability_categories")
    liabilities: Mapped[list[Liability]] = relationship(back_populates="liability_category", passive_deletes="all")


class Liability(Base):
    __tablename__ = "liabilities"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    liability_category_id: Mapped[int] = mapped_column(ForeignKey("liability_categories.id", ondelete="RESTRICT"))
    transaction_currency_id: Mapped[int] = mapped_column(ForeignKey("currencies.id", ondelete="RESTRICT"))
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(100))  # e.g. "iPhone 15 Pro - MediaExpert HP"
    principal_amount: Mapped[Decimal] = mapped_column(
        Numeric(15, 2), doc="Original borrowed/financed amount, excluding interest"
    )
    liability_date: Mapped[datetime] = mapped_column(default=utcnow)
    note: Mapped[str] = mapped_column(String(1000), default="")

    # Relationships
    user: Mapped[User] = relationship(back_populates="liabilities")
    liability_category: Mapped[LiabilityCategory] = relationship(back_populates="liabilities")
    transaction_currency: Mapped[Currency] = relationship(back_populates="liabilities")
    product: Mapped[Product | None] = relationship(back_populates="liabilities")
    expenses: Mapped[list[Expense]] = relationship(back_populates="liability", passive_deletes="all")
    incomes: Mapped[list[Income]] = relationship(back_populates="liability", passive_deletes="all")

    @property
    def total_disbursed(self) -> Decimal:
        """Total cash received against this liability (relevant for Cash Loans)."""
        total = sum((i.amount_in_transaction_currency for i in self.incomes), Decimal("0.00"))
        return total.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def total_repaid(self) -> Decimal:
        """Sum of all linked expense payments (installments / repayments)."""
        total = sum(
            (s.amount_in_transaction_currency for e in self.expenses for s in e.expense_payment_splits), Decimal("0.00")
        )
        return total.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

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

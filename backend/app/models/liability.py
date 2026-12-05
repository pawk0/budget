from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING, Optional

from pydantic import computed_field
from sqlalchemy import UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

from ..utils import utcnow

if TYPE_CHECKING:
    from .currency import Currency
    from .expense import Expense
    from .income import Income
    from .product import Product
    from .user import User


class LiabilityCategory(SQLModel, table=True):
    __tablename__ = "liability_categories"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE")
    name: str = Field(min_length=3, max_length=30, nullable=False)  # e.g. "Hire Purchase", "Cash Loan"
    note: str = Field(default="", max_length=1000, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_liability_category_user_name"),
    )

    user: "User" = Relationship(back_populates="liability_categories")
    liabilities: list["Liability"] = Relationship(back_populates="liability_category", passive_deletes="all")


class Liability(SQLModel, table=True):
    __tablename__ = "liabilities"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE")
    liability_category_id: int = Field(foreign_key="liability_categories.id", nullable=False, ondelete="RESTRICT")
    transaction_currency_id: int = Field(foreign_key="currencies.id", nullable=False, ondelete="RESTRICT")
    product_id: Optional[int] = Field(default=None, foreign_key="products.id", nullable=True, ondelete="SET NULL")
    name: str = Field(min_length=3, max_length=100, nullable=False)  # e.g. "iPhone 15 Pro - MediaExpert HP"
    principal_amount: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                      description="Original borrowed/financed amount, excluding interest")
    liability_date: datetime = Field(default_factory=utcnow, nullable=False)
    note: str = Field(default="", max_length=1000, nullable=False)

    # Relationships
    user: "User" = Relationship(back_populates="liabilities")
    liability_category: "LiabilityCategory" = Relationship(back_populates="liabilities")
    transaction_currency: "Currency" = Relationship(back_populates="liabilities")
    product: Optional["Product"] = Relationship(back_populates="liabilities")
    expenses: list["Expense"] = Relationship(back_populates="liability", passive_deletes="all")
    incomes: list["Income"] = Relationship(back_populates="liability", passive_deletes="all")

    @computed_field
    @property
    def total_disbursed(self) -> Decimal:
        """Total cash received against this liability (relevant for Cash Loans)."""
        total = sum((i.amount_in_transaction_currency for i in self.incomes), Decimal("0.00"))
        return total.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def total_repaid(self) -> Decimal:
        """Sum of all linked expense payments (installments / repayments)."""
        total = sum((s.amount_in_transaction_currency
                     for e in self.expenses
                     for s in e.expense_payment_splits), Decimal("0.00"))
        return total.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def total_interest(self) -> Decimal:
        """Total paid minus principal — i.e. the cost of borrowing."""
        return (self.total_repaid - self.principal_amount).quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def remaining_balance(self) -> Decimal:
        return (self.principal_amount - self.total_repaid).quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def is_settled(self) -> bool:
        return self.remaining_balance <= Decimal("0.00")

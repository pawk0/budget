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
    from .product import Product
    from .shop import Shop
    from .tag import Tag
    from .user import User


class ExpensePaymentSplit(Base):
    __tablename__ = "expense_payment_splits"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    expense_id: Mapped[int] = mapped_column(ForeignKey("expenses.id", ondelete="CASCADE"))
    bank_account_id: Mapped[int] = mapped_column(ForeignKey("bank_accounts.id", ondelete="RESTRICT"))
    amount_in_transaction_currency: Mapped[Decimal] = mapped_column(
        Numeric(15, 2), doc="Split amount in transaction currency"
    )
    amount_in_bank_account_currency: Mapped[Decimal] = mapped_column(
        Numeric(15, 2), doc="Split amount in bank account's currency"
    )

    # Relationships
    user: Mapped[User] = relationship(back_populates="expense_payment_splits")
    expense: Mapped[Expense] = relationship(back_populates="expense_payment_splits")
    bank_account: Mapped[BankAccount] = relationship(back_populates="expense_payment_splits")

    @property
    def amount_in_user_currency(self) -> Decimal:  # Split amount in user's base currency
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        if self.bank_account.currency_id == self.user.base_currency_id:
            return self.amount_in_bank_account_currency

        # amount / EURPLN rate
        value = self.amount_in_transaction_currency / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


class ExpenseItem(Base):
    __tablename__ = "expense_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    expense_id: Mapped[int] = mapped_column(ForeignKey("expenses.id", ondelete="CASCADE"), doc="Associated expense")
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), doc="Purchased product")
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 4), doc="Quantity of the product purchased")
    unit_price: Mapped[Decimal] = mapped_column(Numeric(15, 2), doc="Unit price of the product in expense currency")

    __table_args__ = (UniqueConstraint("expense_id", "product_id", name="uq_expense_item_expense_product"),)

    # Relationships
    user: Mapped[User] = relationship(back_populates="expense_items")
    expense: Mapped[Expense] = relationship(back_populates="expense_items")
    product: Mapped[Product] = relationship(back_populates="expense_items")

    @property
    def total_price(self) -> Decimal:
        value = self.quantity * self.unit_price
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def unit_price_in_user_currency(self) -> Decimal:
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.unit_price

        value = self.unit_price / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def total_price_in_user_currency(self) -> Decimal:
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.total_price

        value = self.total_price / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


class Expense(Base):
    __tablename__ = "expenses"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("shops.id", ondelete="RESTRICT"), doc="Shop where the expense occurred"
    )
    transaction_currency_id: Mapped[int] = mapped_column(
        ForeignKey("currencies.id", ondelete="RESTRICT"), doc="Currency of the expense"
    )
    expense_date: Mapped[datetime] = mapped_column(default=utcnow, doc="Date of the expense")
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")
    liability_id: Mapped[int | None] = mapped_column(
        ForeignKey("liabilities.id", ondelete="SET NULL"),
        doc="Links this expense (installment/repayment) to a liability",
    )

    # Relationships
    user: Mapped[User] = relationship(back_populates="expenses")
    shop: Mapped[Shop] = relationship(back_populates="expenses")
    transaction_currency: Mapped[Currency] = relationship(back_populates="expenses")
    expense_items: Mapped[list[ExpenseItem]] = relationship(
        back_populates="expense",
        cascade="all, delete-orphan",  # Delete items when expense is deleted
    )
    expense_payment_splits: Mapped[list[ExpensePaymentSplit]] = relationship(
        back_populates="expense",
        cascade="all, delete-orphan",  # Delete splits when expense is deleted
    )
    tags: Mapped[list[Tag]] = relationship(back_populates="expenses", secondary="expense_tags")
    liability: Mapped[Liability | None] = relationship(back_populates="expenses")

    @property
    def amount_in_transaction_currency(self) -> Decimal:
        """
        Compute the total amount in transaction currency for this expense.
        This is calculated by summing the amounts from the associated payment splits.
        If no splits are found, it falls back to summing the total price from expense items.
        They are expected to be equal when both exist.
        """
        if len(self.expense_payment_splits) > 0:
            total = sum(
                (split.amount_in_transaction_currency for split in self.expense_payment_splits), Decimal("0.00")
            )
        else:
            total = sum((item.total_price for item in self.expense_items), Decimal("0.00"))
        return total.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def amount_in_user_currency(self) -> Decimal:
        if self.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        value = self.amount_in_transaction_currency / self.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def tag_ids(self) -> list[int]:
        return [i.id for i in self.tags]

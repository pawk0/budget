from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Numeric, UniqueConstraint
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from ..utils import utcnow
from .base import Base, IntPK, Money, Note, Tagged, UserFK, round_money, to_user_currency
from .exchange_rate import rate_to_base_on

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
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    expense_id: Mapped[int] = mapped_column(ForeignKey("expenses.id", ondelete="CASCADE"))
    bank_account_id: Mapped[int] = mapped_column(ForeignKey("bank_accounts.id", ondelete="RESTRICT"))
    amount_in_transaction_currency: Mapped[Money] = mapped_column(doc="Split amount in transaction currency")
    amount_in_bank_account_currency: Mapped[Money] = mapped_column(doc="Split amount in bank account's currency")

    # One split per account per expense.
    __table_args__ = (
        UniqueConstraint("expense_id", "bank_account_id", name="uq_expense_payment_split_expense_bank_account"),
    )

    # Relationships
    user: Mapped[User] = relationship(back_populates="expense_payment_splits")
    expense: Mapped[Expense] = relationship(back_populates="expense_payment_splits")
    bank_account: Mapped[BankAccount] = relationship(back_populates="expense_payment_splits")

    @property
    def amount_in_user_currency(self) -> Decimal:  # Split amount in user's base currency
        base_currency_id = self.user.base_currency_id
        # Foreign purchase paid from a base-currency account: the charged amount is the actual value.
        if (
            self.expense.transaction_currency_id != base_currency_id
            and self.bank_account.currency_id == base_currency_id
        ):
            return self.amount_in_bank_account_currency
        return to_user_currency(
            self.amount_in_transaction_currency, self.expense.transaction_currency, self.user, self.expense.rate_to_base
        )


class ExpenseItem(Base):
    __tablename__ = "expense_items"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    expense_id: Mapped[int] = mapped_column(ForeignKey("expenses.id", ondelete="CASCADE"), doc="Associated expense")
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), doc="Purchased product")
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 4), doc="Quantity of the product purchased")
    unit_price: Mapped[Money] = mapped_column(doc="Unit price of the product in expense currency")

    __table_args__ = (UniqueConstraint("expense_id", "product_id", name="uq_expense_item_expense_product"),)

    # Relationships
    user: Mapped[User] = relationship(back_populates="expense_items")
    expense: Mapped[Expense] = relationship(back_populates="expense_items")
    product: Mapped[Product] = relationship(back_populates="expense_items")

    @property
    def total_price(self) -> Decimal:
        return round_money(self.quantity * self.unit_price)

    @property
    def unit_price_in_user_currency(self) -> Decimal:
        return to_user_currency(
            self.unit_price, self.expense.transaction_currency, self.user, self.expense.rate_to_base
        )

    @property
    def total_price_in_user_currency(self) -> Decimal:
        return to_user_currency(
            self.total_price, self.expense.transaction_currency, self.user, self.expense.rate_to_base
        )


class Expense(Tagged, Base):
    __tablename__ = "expenses"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    shop_id: Mapped[int] = mapped_column(
        ForeignKey("shops.id", ondelete="RESTRICT"), doc="Shop where the expense occurred"
    )
    transaction_currency_id: Mapped[int] = mapped_column(
        ForeignKey("currencies.id", ondelete="RESTRICT"), doc="Currency of the expense"
    )
    expense_date: Mapped[datetime] = mapped_column(default=utcnow, doc="Date of the expense")
    note: Mapped[Note]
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

    if TYPE_CHECKING:
        # The transaction currency's rate in the user's base currency on the expense date (None for the base currency).
        # Computed in SQL; see the column_property assigned below the class.
        rate_to_base: Mapped[Decimal | None]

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
        return round_money(total)

    @property
    def amount_in_user_currency(self) -> Decimal:
        """The sum of the payment splits' amounts in the user's currency, so it agrees with them.

        A split paid from a base-currency account counts what was actually charged, not a conversion at a rate.
        With no splits, the items' total is converted at the rate on the expense date.
        """
        if self.expense_payment_splits:
            return sum((split.amount_in_user_currency for split in self.expense_payment_splits), Decimal("0.00"))
        return to_user_currency(
            self.amount_in_transaction_currency, self.transaction_currency, self.user, self.rate_to_base
        )


Expense.rate_to_base = column_property(
    rate_to_base_on(Expense.transaction_currency_id, Expense.user_id, Expense.expense_date)
)

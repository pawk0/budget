from typing import Optional, TYPE_CHECKING
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from pydantic import computed_field

from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import UniqueConstraint

from ..utils import utcnow
from .tag import ExpenseTag

if TYPE_CHECKING:
    from .user import User
    from .currency import Currency
    from .shop import Shop
    from .bank_account import BankAccount
    from .product import Product
    from .tag import Tag
    from .liabilities import Liability


class ExpensePaymentSplit(SQLModel, table=True):
    __tablename__ = "expense_payment_splits"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE")
    expense_id: int = Field(foreign_key="expenses.id", nullable=False, ondelete="CASCADE")
    bank_account_id: int = Field(foreign_key="bank_accounts.id", ondelete="RESTRICT", nullable=False)
    amount_in_transaction_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                    description="Split amount in transaction currency")
    amount_in_bank_account_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                     description="Split amount in bank account's currency")

    # Relationships
    user: "User" = Relationship(back_populates="expense_payment_splits")
    expense: "Expense" = Relationship(back_populates="expense_payment_splits")
    bank_account: "BankAccount" = Relationship(back_populates="expense_payment_splits")

    @computed_field
    @property
    def amount_in_user_currency(self) -> Decimal:  # Split amount in user's base currency
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        if self.bank_account.currency_id == self.user.base_currency_id:
            return self.amount_in_bank_account_currency

        # amount / EURPLN rate
        value = self.amount_in_transaction_currency / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


class ExpenseItem(SQLModel, table=True):
    __tablename__ = "expense_items"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    expense_id: int = Field(foreign_key="expenses.id", nullable=False, ondelete="CASCADE",
                            description="Associated expense")
    product_id: int = Field(foreign_key="products.id", nullable=False, ondelete="RESTRICT",
                            description="Purchased product")
    quantity: Decimal = Field(max_digits=10, decimal_places=4, nullable=False,
                              description="Quantity of the product purchased")
    unit_price: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                description="Unit price of the product in expense currency")

    __table_args__ = (
        UniqueConstraint("expense_id", "product_id", name="uq_expense_item_expense_product"),
    )

    # Relationships
    user: "User" = Relationship(back_populates="expense_items")
    expense: "Expense" = Relationship(back_populates="expense_items")
    product: "Product" = Relationship(back_populates="expense_items")

    @computed_field
    @property
    def total_price(self) -> Decimal:
        value = self.quantity * self.unit_price
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def unit_price_in_user_currency(self) -> Decimal:
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.unit_price

        value = self.unit_price / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def total_price_in_user_currency(self) -> Decimal:
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.total_price

        value = self.total_price / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


class Expense(SQLModel, table=True):
    __tablename__ = "expenses"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    shop_id: int = Field(foreign_key="shops.id", nullable=False, ondelete="RESTRICT",
                         description="Shop where the expense occurred")
    transaction_currency_id: int = Field(foreign_key="currencies.id", nullable=False, ondelete="RESTRICT",
                                         description="Currency of the expense")
    expense_date: datetime = Field(default_factory=utcnow, nullable=False,
                                   description="Date of the expense")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    # Relationships
    user: "User" = Relationship(back_populates="expenses")
    shop: "Shop" = Relationship(back_populates="expenses")
    transaction_currency: "Currency" = Relationship(back_populates="expenses")
    expense_items: list["ExpenseItem"] = Relationship(
        back_populates="expense",
        cascade_delete=True,  # Delete items when expense is deleted
        passive_deletes=False
    )
    expense_payment_splits: list["ExpensePaymentSplit"] = Relationship(
        back_populates="expense",
        cascade_delete=True,  # Delete splits when expense is deleted
        passive_deletes=False
    )
    tags: list["Tag"] = Relationship(back_populates="expenses", link_model=ExpenseTag)

    liability_id: Optional[int] = Field(
        default=None, foreign_key="liabilities.id", nullable=True, ondelete="SET NULL",
        description="Links this expense (installment/repayment) to a liability"
    )
    liability: Optional["Liability"] = Relationship(back_populates="expenses")

    @computed_field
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
                (split.amount_in_transaction_currency for split in self.expense_payment_splits),
                Decimal("0.00")
            )
        else:
            total = sum(
                (item.total_price for item in self.expense_items),
                Decimal("0.00")
            )
        return total.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def amount_in_user_currency(self) -> Decimal:
        if self.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        value = self.amount_in_transaction_currency / self.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def tag_ids(self) -> list[int]:
        return [i.id for i in self.tags]

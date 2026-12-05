from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..utils import utcnow
from .base import Base

if TYPE_CHECKING:
    from .currency import Currency
    from .expense import ExpensePaymentSplit
    from .income import Income
    from .transfer import Transfer
    from .user import User


class AccountGroup(Base):
    __tablename__ = "account_groups"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    name: Mapped[str] = mapped_column(String(30), doc="Account group name")
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_account_group_user_name"),)

    # Relationships:
    user: Mapped[User] = relationship(back_populates="account_groups")
    bank_accounts: Mapped[list[BankAccount]] = relationship(back_populates="account_group", passive_deletes="all")


class BankAccount(Base):
    __tablename__ = "bank_accounts"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    bank_account_group_id: Mapped[int] = mapped_column(
        ForeignKey("account_groups.id", ondelete="RESTRICT"), doc="Associated account group"
    )
    currency_id: Mapped[int] = mapped_column(
        ForeignKey("currencies.id", ondelete="RESTRICT"), doc="Currency of the bank account"
    )
    name: Mapped[str] = mapped_column(String(50), doc="Bank account name")
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")
    is_included_in_total: Mapped[bool] = mapped_column(default=True, doc="Include in total calculations")
    is_visible: Mapped[bool] = mapped_column(default=True, doc="Visibility status of the account")
    created_at: Mapped[datetime] = mapped_column(default=utcnow, doc="Account creation date")

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_bank_account_user_name"),)

    # Relationships:
    user: Mapped[User] = relationship(back_populates="bank_accounts")
    account_group: Mapped[AccountGroup] = relationship(back_populates="bank_accounts")
    currency: Mapped[Currency] = relationship(back_populates="bank_accounts")

    incomes: Mapped[list[Income]] = relationship(back_populates="bank_account", passive_deletes="all")
    transfers_from: Mapped[list[Transfer]] = relationship(
        back_populates="from_account",
        passive_deletes="all",
        foreign_keys="[Transfer.from_account_id]",
        primaryjoin="BankAccount.id == Transfer.from_account_id",
    )
    transfers_to: Mapped[list[Transfer]] = relationship(
        back_populates="to_account",
        passive_deletes="all",
        foreign_keys="[Transfer.to_account_id]",
        primaryjoin="BankAccount.id == Transfer.to_account_id",
    )
    expense_payment_splits: Mapped[list[ExpensePaymentSplit]] = relationship(
        back_populates="bank_account", passive_deletes="all"
    )

    @property
    def balance(self) -> Decimal:
        balance = Decimal(0)

        for income in self.incomes:
            balance += income.amount_in_bank_account_currency
        for expense_split in self.expense_payment_splits:
            balance -= expense_split.amount_in_bank_account_currency
        for transfer_from in self.transfers_from:
            balance -= transfer_from.amount_in_source_currency
        for transfer_to in self.transfers_to:
            balance += transfer_to.amount_in_destination_currency

        return balance.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def balance_in_user_currency(self) -> Decimal:
        if self.currency_id != self.user.base_currency_id:
            value = self.balance * self.currency.exchange_rate
            return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

        return self.balance

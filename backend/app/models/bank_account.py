from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Numeric, String, UniqueConstraint, func, literal, select, type_coerce
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from ..utils import utcnow
from .base import Base, IntPK, Note, UserFK
from .expense import ExpensePaymentSplit
from .income import Income
from .transfer import Transfer

if TYPE_CHECKING:
    from .currency import Currency
    from .user import User


class AccountGroup(Base):
    __tablename__ = "account_groups"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    name: Mapped[str] = mapped_column(String(30), doc="Account group name")
    note: Mapped[Note]

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_account_group_user_name"),)

    # Relationships:
    user: Mapped[User] = relationship(back_populates="account_groups")
    bank_accounts: Mapped[list[BankAccount]] = relationship(back_populates="account_group", passive_deletes="all")


class BankAccount(Base):
    __tablename__ = "bank_accounts"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    bank_account_group_id: Mapped[int] = mapped_column(
        ForeignKey("account_groups.id", ondelete="RESTRICT"), doc="Associated account group"
    )
    currency_id: Mapped[int] = mapped_column(
        ForeignKey("currencies.id", ondelete="RESTRICT"), doc="Currency of the bank account"
    )
    name: Mapped[str] = mapped_column(String(50), doc="Bank account name")
    note: Mapped[Note]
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

    if TYPE_CHECKING:
        # Computed in SQL; see the column_property assigned below the class.
        balance: Mapped[Decimal]

    @property
    def balance_in_user_currency(self) -> Decimal:
        if self.currency_id != self.user.base_currency_id:
            value = self.balance * self.currency.exchange_rate
            return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

        return self.balance


def _sum_per_account(amount_column, account_id_column, table_class):
    """Sum of `amount_column` over the rows of `table_class` that point at the outer query's bank account."""
    zero = literal(Decimal("0.00"), Numeric(15, 2))
    return (
        select(func.coalesce(func.sum(amount_column), zero))
        .where(account_id_column == BankAccount.id)
        .correlate_except(table_class)
        .scalar_subquery()
    )


# Balance in the account's own currency: incomes and incoming transfers minus expense splits and outgoing transfers.
# Deferred, so it is computed only when read, or in the main query when it asks for `undefer(BankAccount.balance)`.
BankAccount.balance = column_property(
    type_coerce(
        _sum_per_account(Income.amount_in_bank_account_currency, Income.bank_account_id, Income)
        - _sum_per_account(
            ExpensePaymentSplit.amount_in_bank_account_currency,
            ExpensePaymentSplit.bank_account_id,
            ExpensePaymentSplit,
        )
        - _sum_per_account(Transfer.amount_in_source_currency, Transfer.from_account_id, Transfer)
        + _sum_per_account(Transfer.amount_in_destination_currency, Transfer.to_account_id, Transfer),
        Numeric(15, 2),
    ),
    deferred=True,
)

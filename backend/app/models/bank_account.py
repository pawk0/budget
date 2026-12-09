from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Numeric, String, UniqueConstraint, select, type_coerce
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from ..enums import AccountKind
from ..utils import utcnow
from .base import Base, IntPK, Note, UserFK, money_sum, to_user_currency
from .exchange_rate import rate_to_base_on
from .expense import ExpensePaymentSplit
from .income import Income
from .transfer import Transfer

if TYPE_CHECKING:
    from .currency import Currency
    from .liability import Liability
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
    kind: Mapped[str] = mapped_column(String(10), default=AccountKind.OWN, doc="OWN or LOAN; see AccountKind")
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
    liability: Mapped[Liability | None] = relationship(back_populates="bank_account", passive_deletes="all")

    if TYPE_CHECKING:
        # Computed in SQL; see the column_property assigned below the class.
        balance: Mapped[Decimal]

    @property
    def balance_in_user_currency(self) -> Decimal:
        return to_user_currency(self.balance, self.currency, self.user, self.currency.exchange_rate)


# Balance in the account's own currency: incomes and incoming transfers minus expense splits and outgoing transfers.
# Deferred, so it is computed only when read, or in the main query when it asks for `undefer(BankAccount.balance)`.
BankAccount.balance = column_property(
    type_coerce(
        money_sum(
            Income.amount_in_bank_account_currency, Income.bank_account_id == BankAccount.id, own_tables=(Income,)
        )
        - money_sum(
            ExpensePaymentSplit.amount_in_bank_account_currency,
            ExpensePaymentSplit.bank_account_id == BankAccount.id,
            own_tables=(ExpensePaymentSplit,),
        )
        - money_sum(
            Transfer.amount_in_source_currency, Transfer.from_account_id == BankAccount.id, own_tables=(Transfer,)
        )
        + money_sum(
            Transfer.amount_in_destination_currency,
            Transfer.to_account_id == BankAccount.id,
            own_tables=(Transfer,),
        ),
        Numeric(15, 2),
    ),
    deferred=True,
)


Transfer.rate_to_base = column_property(
    rate_to_base_on(
        select(BankAccount.currency_id)
        .where(BankAccount.id == Transfer.from_account_id)
        .correlate_except(BankAccount)
        .scalar_subquery(),
        Transfer.user_id,
        Transfer.transfer_date,
    )
)

from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING, Optional

from pydantic import computed_field
from sqlalchemy import UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

from ..utils import utcnow

if TYPE_CHECKING:
    from .currency import Currency
    from .expense import ExpensePaymentSplit
    from .income import Income
    from .transfer import Transfer
    from .user import User

class AccountGroup(SQLModel, table=True):
    __tablename__ = "account_groups"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Account group name")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_account_group_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="account_groups")
    bank_accounts: list["BankAccount"] = Relationship(back_populates="account_group", passive_deletes="all")


class BankAccount(SQLModel, table=True):
    __tablename__ = "bank_accounts"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    bank_account_group_id: int = Field(foreign_key="account_groups.id", nullable=False, ondelete="RESTRICT",
                                       description="Associated account group")
    currency_id: int = Field(foreign_key="currencies.id", nullable=False, ondelete="RESTRICT",
                             description="Currency of the bank account")
    name: str = Field(min_length=3, max_length=50, nullable=False, description="Bank account name")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")
    is_included_in_total: bool = Field(default=True, nullable=False, description="Include in total calculations")
    is_visible: bool = Field(default=True, nullable=False, description="Visibility status of the account")
    created_at: datetime = Field(default_factory=utcnow, nullable=False,
                                 description="Account creation date")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_bank_account_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="bank_accounts")
    account_group: "AccountGroup" = Relationship(back_populates="bank_accounts")
    currency: "Currency" = Relationship(back_populates="bank_accounts")

    incomes: list["Income"] = Relationship(back_populates="bank_account", passive_deletes="all")
    transfers_from: list['Transfer'] = Relationship(
        back_populates='from_account', passive_deletes="all",
        sa_relationship_kwargs={
            "foreign_keys": '[Transfer.from_account_id]',
            "primaryjoin": "BankAccount.id == Transfer.from_account_id"
        }
    )
    transfers_to: list['Transfer'] = Relationship(
        back_populates='to_account', passive_deletes="all",
        sa_relationship_kwargs={
            "foreign_keys": '[Transfer.to_account_id]',
            "primaryjoin": "BankAccount.id == Transfer.to_account_id"
        }
    )
    expense_payment_splits: list["ExpensePaymentSplit"] = Relationship(
        back_populates="bank_account",
        passive_deletes="all"
    )

    @computed_field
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

    @computed_field
    @property
    def balance_in_user_currency(self) -> Decimal:
        if self.currency_id != self.user.base_currency_id:
            value = self.balance * self.currency.exchange_rate
            return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

        return self.balance

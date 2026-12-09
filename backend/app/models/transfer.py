from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..utils import utcnow
from .base import Base, IntPK, Money, Note, Tagged, UserFK, to_user_currency

if TYPE_CHECKING:
    from .bank_account import BankAccount
    from .tag import Tag
    from .user import User


class Transfer(Tagged, Base):
    __tablename__ = "transfers"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    from_account_id: Mapped[int] = mapped_column(
        ForeignKey("bank_accounts.id", ondelete="RESTRICT"), doc="Source bank account"
    )
    to_account_id: Mapped[int] = mapped_column(
        ForeignKey("bank_accounts.id", ondelete="RESTRICT"), doc="Destination bank account"
    )
    amount_in_source_currency: Mapped[Money] = mapped_column(
        doc="Amount deducted from source account (in source account currency)"
    )
    amount_in_destination_currency: Mapped[Money] = mapped_column(
        doc="Amount credited to destination account (in destination account currency)"
    )
    transfer_date: Mapped[datetime] = mapped_column(default=utcnow, doc="Transfer creation timestamp")
    note: Mapped[Note]

    # Relationships:
    user: Mapped[User] = relationship(back_populates="transfers")
    from_account: Mapped[BankAccount] = relationship(
        back_populates="transfers_from",
        foreign_keys="[Transfer.from_account_id]",
        primaryjoin="Transfer.from_account_id == BankAccount.id",
    )
    to_account: Mapped[BankAccount] = relationship(
        back_populates="transfers_to",
        foreign_keys="[Transfer.to_account_id]",
        primaryjoin="Transfer.to_account_id == BankAccount.id",
    )
    tags: Mapped[list[Tag]] = relationship(back_populates="transfers", secondary="transfer_tags")

    if TYPE_CHECKING:
        # The source account currency's rate in the user's base currency on the transfer date (None for the base
        # currency). Computed in SQL; see the column_property assigned in bank_account.py, where BankAccount exists.
        rate_to_base: Mapped[Decimal | None]

    @property
    def amount_in_user_currency(self) -> Decimal:  # Total amount in user's base currency (e.g., PLN)
        base_currency_id = self.user.base_currency_id
        # Into a base-currency account from a foreign one: the credited amount is the actual value.
        if self.to_account.currency_id == base_currency_id != self.from_account.currency_id:
            return self.amount_in_destination_currency
        return to_user_currency(
            self.amount_in_source_currency, self.from_account.currency, self.user, self.rate_to_base
        )

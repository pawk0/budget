from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..utils import utcnow
from .base import Base

if TYPE_CHECKING:
    from .bank_account import BankAccount
    from .tag import Tag
    from .user import User


class Transfer(Base):
    __tablename__ = "transfers"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    from_account_id: Mapped[int] = mapped_column(
        ForeignKey("bank_accounts.id", ondelete="RESTRICT"), doc="Source bank account"
    )
    to_account_id: Mapped[int] = mapped_column(
        ForeignKey("bank_accounts.id", ondelete="RESTRICT"), doc="Destination bank account"
    )
    amount_in_source_currency: Mapped[Decimal] = mapped_column(
        Numeric(15, 2), doc="Amount deducted from source account (in source account currency)"
    )
    amount_in_destination_currency: Mapped[Decimal] = mapped_column(
        Numeric(15, 2), doc="Amount credited to destination account (in destination account currency)"
    )
    transfer_date: Mapped[datetime] = mapped_column(default=utcnow, doc="Transfer creation timestamp")
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")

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

    @property
    def amount_in_user_currency(self) -> Decimal:  # Total amount in user's base currency (e.g., PLN)
        currency_from_id = self.from_account.currency.id
        currency_to_id = self.to_account.currency.id
        currency_user_id = self.user.base_currency_id

        if currency_from_id == currency_user_id == currency_to_id:
            return self.amount_in_source_currency

        if currency_from_id == currency_user_id != currency_to_id:
            return self.amount_in_source_currency

        if currency_to_id == currency_user_id != currency_from_id:
            return self.amount_in_destination_currency

        value = self.amount_in_source_currency / self.from_account.currency.exchange_rate  # amount / EURPLN rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @property
    def tag_ids(self) -> list[int]:
        return [i.id for i in self.tags]

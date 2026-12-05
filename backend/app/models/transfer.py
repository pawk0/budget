from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING, Optional

from pydantic import computed_field
from sqlmodel import Field, Relationship, SQLModel

from ..utils import utcnow
from .tag import TransferTag

if TYPE_CHECKING:
    from .bank_account import BankAccount
    from .tag import Tag
    from .user import User


class Transfer(SQLModel, table=True):
    __tablename__ = "transfers"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    from_account_id: int = Field(
        foreign_key="bank_accounts.id", nullable=False, ondelete="RESTRICT", description="Source bank account")
    to_account_id: int = Field(
        foreign_key="bank_accounts.id", nullable=False, ondelete="RESTRICT", description="Destination bank account")
    amount_in_source_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                               description="Amount deducted from source account (in source account currency)")
    amount_in_destination_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                    description="Amount credited to destination account (in destination account currency)")
    transfer_date: datetime = Field(default_factory=utcnow, nullable=False, description="Transfer creation timestamp")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    # Relationships:
    user: "User" = Relationship(back_populates="transfers")
    from_account: "BankAccount" = Relationship(
        back_populates="transfers_from",
        sa_relationship_kwargs={
            "foreign_keys": "[Transfer.from_account_id]",
            "primaryjoin": "Transfer.from_account_id == BankAccount.id"
        }
    )
    to_account: "BankAccount" = Relationship(
        back_populates="transfers_to",
        sa_relationship_kwargs={
            "foreign_keys": "[Transfer.to_account_id]",
            "primaryjoin": "Transfer.to_account_id == BankAccount.id"
        }
    )
    tags: list["Tag"] = Relationship(back_populates="transfers", link_model=TransferTag)

    @computed_field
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

    @computed_field
    @property
    def tag_ids(self) -> list[int]:
        return [i.id for i in self.tags]

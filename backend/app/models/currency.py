from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Optional

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

from ..utils import utcnow

if TYPE_CHECKING:
    from .bank_account import BankAccount
    from .expense import Expense
    from .income import Income
    from .liability import Liability
    from .user import User

class Currency(SQLModel, table=True):
    __tablename__ = "currencies"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Currency name")
    iso_code: str = Field(min_length=3, max_length=3, nullable=False, description="ISO currency code (e.g., USD, EUR)")
    is_custom: bool = Field(default=False, nullable=False, description="Flag used to differentiate custom currencies")
    exchange_rate: Decimal = Field(
        default=Decimal("1.0"), max_digits=15, decimal_places=8, nullable=False,
        description="Latest Mid-market rate representing the amount of Base User currency per Currency"
                    "(EURPLN, USDPLN etc.)"
    )
    updated_at: datetime = Field(default_factory=utcnow, nullable=False,
                                 description="Exchange rate last updated at")

    __table_args__ = (
        UniqueConstraint("user_id", "iso_code", name="uq_currency_user_iso_code"),
        UniqueConstraint("user_id", "name", name="uq_currency_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(
        back_populates="currencies",
        sa_relationship_kwargs={
            "foreign_keys": "[Currency.user_id]",
            "primaryjoin": "User.id == Currency.user_id"
        }
    )
    bank_accounts: list["BankAccount"] = Relationship(back_populates="currency", passive_deletes="all")
    incomes: list["Income"] = Relationship(back_populates="transaction_currency", passive_deletes="all")
    expenses: list["Expense"] = Relationship(back_populates="transaction_currency", passive_deletes="all")
    liabilities: list["Liability"] = Relationship(back_populates="transaction_currency", passive_deletes="all")

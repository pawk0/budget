from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..utils import utcnow
from .base import Base

if TYPE_CHECKING:
    from .bank_account import BankAccount
    from .expense import Expense
    from .income import Income
    from .liability import Liability
    from .user import User


class Currency(Base):
    __tablename__ = "currencies"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    name: Mapped[str] = mapped_column(String(30), doc="Currency name")
    iso_code: Mapped[str] = mapped_column(String(3), doc="ISO currency code (e.g., USD, EUR)")
    is_custom: Mapped[bool] = mapped_column(default=False, doc="Flag used to differentiate custom currencies")
    exchange_rate: Mapped[Decimal] = mapped_column(
        Numeric(15, 8),
        default=Decimal("1.0"),
        doc="Latest Mid-market rate representing the amount of Base User currency per Currency(EURPLN, USDPLN etc.)",
    )
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, doc="Exchange rate last updated at")

    __table_args__ = (
        UniqueConstraint("user_id", "iso_code", name="uq_currency_user_iso_code"),
        UniqueConstraint("user_id", "name", name="uq_currency_user_name"),
    )

    # Relationships:
    user: Mapped[User] = relationship(
        back_populates="currencies",
        foreign_keys="[Currency.user_id]",
        primaryjoin="User.id == Currency.user_id",
    )
    bank_accounts: Mapped[list[BankAccount]] = relationship(back_populates="currency", passive_deletes="all")
    incomes: Mapped[list[Income]] = relationship(back_populates="transaction_currency", passive_deletes="all")
    expenses: Mapped[list[Expense]] = relationship(back_populates="transaction_currency", passive_deletes="all")
    liabilities: Mapped[list[Liability]] = relationship(back_populates="transaction_currency", passive_deletes="all")

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from ..utils import utcnow
from .base import Base, IntPK, Money, Note, UserFK, money_sum, round_money
from .expense import ExpensePaymentSplit
from .income import Income
from .transfer import Transfer

if TYPE_CHECKING:
    from .bank_account import BankAccount
    from .product import Product
    from .user import User


class LiabilityCategory(Base):
    __tablename__ = "liability_categories"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    name: Mapped[str] = mapped_column(String(30))  # e.g. "Hire Purchase", "Cash Loan"
    note: Mapped[Note]

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_liability_category_user_name"),)

    user: Mapped[User] = relationship(back_populates="liability_categories")
    liabilities: Mapped[list[Liability]] = relationship(back_populates="liability_category", passive_deletes="all")


class Liability(Base):
    """The terms of a loan or an installment purchase. Its money moves through its LOAN account (see AccountKind).

    Amounts, the terms' and the computed ones, are in the account's currency.
    """

    __tablename__ = "liabilities"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK]
    bank_account_id: Mapped[int] = mapped_column(
        ForeignKey("bank_accounts.id", ondelete="RESTRICT"), unique=True, doc="The LOAN account that tracks it"
    )
    liability_category_id: Mapped[int] = mapped_column(ForeignKey("liability_categories.id", ondelete="RESTRICT"))
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), doc="What was bought with it, for an installment purchase"
    )
    principal_amount: Mapped[Money] = mapped_column(doc="Amount borrowed or financed, excluding interest and fees")
    start_date: Mapped[datetime] = mapped_column(default=utcnow)
    installment_count: Mapped[int | None] = mapped_column(doc="Number of installments agreed")
    installment_amount: Mapped[Money | None] = mapped_column(doc="Amount of one installment agreed")
    note: Mapped[Note]

    # Relationships
    user: Mapped[User] = relationship(back_populates="liabilities")
    bank_account: Mapped[BankAccount] = relationship(back_populates="liability")
    liability_category: Mapped[LiabilityCategory] = relationship(back_populates="liabilities")
    product: Mapped[Product | None] = relationship(back_populates="liabilities")

    if TYPE_CHECKING:
        # Computed in SQL; see the column_property assignments below the class.
        total_borrowed: Mapped[Decimal]
        total_repaid: Mapped[Decimal]

    @property
    def amount_owed(self) -> Decimal:
        """What is still owed, as far as recorded; negative if more was repaid than borrowed."""
        return round_money(self.total_borrowed - self.total_repaid)

    @property
    def is_settled(self) -> bool:
        """Something was borrowed and all of it, interest and fees included, has been repaid."""
        return self.total_borrowed > 0 and self.amount_owed <= 0


# Totals of the LOAN account's records, in its currency; together they make up its balance (repaid - borrowed).
# Deferred, so they are computed only when read, or in the main query when it asks for them with `undefer(...)`.
Liability.total_borrowed = column_property(
    # What the lender paid or charged: purchases paid from the account, payouts transferred out of it, interest, fees.
    money_sum(
        ExpensePaymentSplit.amount_in_bank_account_currency,
        ExpensePaymentSplit.bank_account_id == Liability.bank_account_id,
        own_tables=(ExpensePaymentSplit,),
    )
    + money_sum(
        Transfer.amount_in_source_currency,
        Transfer.from_account_id == Liability.bank_account_id,
        own_tables=(Transfer,),
    ),
    deferred=True,
)
Liability.total_repaid = column_property(
    # Installments transferred into the account, and any money credited to it (e.g. a refund from the lender).
    money_sum(
        Transfer.amount_in_destination_currency,
        Transfer.to_account_id == Liability.bank_account_id,
        own_tables=(Transfer,),
    )
    + money_sum(
        Income.amount_in_bank_account_currency,
        Income.bank_account_id == Liability.bank_account_id,
        own_tables=(Income,),
    ),
    deferred=True,
)

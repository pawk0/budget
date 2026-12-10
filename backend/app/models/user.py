from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, IntPK

if TYPE_CHECKING:
    from .bank_account import AccountGroup, BankAccount
    from .currency import Currency
    from .expense import Expense, ExpenseItem, ExpensePaymentSplit
    from .income import Income, IncomeCategory
    from .liability import Liability, LiabilityCategory
    from .login_session import LoginSession
    from .product import Product, ProductCategory
    from .shop import Shop
    from .tag import Tag
    from .transfer import Transfer


class User(Base):
    __tablename__ = "users"
    id: Mapped[IntPK]
    login: Mapped[str] = mapped_column(String(50), unique=True, doc="User login")
    password_hash: Mapped[str] = mapped_column(String(255), doc="Hashed user password")
    # use_alter: users and currencies reference each other, so let SQLAlchemy create the constraint
    # after both tables exist and drop it appropriately.
    base_currency_id: Mapped[int | None] = mapped_column(
        ForeignKey("currencies.id", name="fk_user_base_currency_id", ondelete="SET NULL", use_alter=True),
        doc="User's base currency",
    )

    # Relationships:
    base_currency: Mapped[Currency | None] = relationship(  # only base currency
        foreign_keys="[User.base_currency_id]",
        primaryjoin="User.base_currency_id == Currency.id",
        passive_deletes="all",
    )
    currencies: Mapped[list[Currency]] = relationship(  # list of all User's currencies
        back_populates="user",
        foreign_keys="[Currency.user_id]",
        primaryjoin="User.id == Currency.user_id",
        cascade="all, delete-orphan",
    )
    # Owned objects are deleted together with the user:
    product_categories: Mapped[list[ProductCategory]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    products: Mapped[list[Product]] = relationship(back_populates="user", cascade="all, delete-orphan")
    shops: Mapped[list[Shop]] = relationship(back_populates="user", cascade="all, delete-orphan")
    account_groups: Mapped[list[AccountGroup]] = relationship(back_populates="user", cascade="all, delete-orphan")
    bank_accounts: Mapped[list[BankAccount]] = relationship(back_populates="user", cascade="all, delete-orphan")
    income_categories: Mapped[list[IncomeCategory]] = relationship(back_populates="user", cascade="all, delete-orphan")
    incomes: Mapped[list[Income]] = relationship(back_populates="user", cascade="all, delete-orphan")
    transfers: Mapped[list[Transfer]] = relationship(back_populates="user", cascade="all, delete-orphan")
    expenses: Mapped[list[Expense]] = relationship(back_populates="user", cascade="all, delete-orphan")
    expense_items: Mapped[list[ExpenseItem]] = relationship(back_populates="user", cascade="all, delete-orphan")
    expense_payment_splits: Mapped[list[ExpensePaymentSplit]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    tags: Mapped[list[Tag]] = relationship(back_populates="user", cascade="all, delete-orphan")
    liability_categories: Mapped[list[LiabilityCategory]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )
    liabilities: Mapped[list[Liability]] = relationship(back_populates="user", cascade="all, delete-orphan")
    login_sessions: Mapped[list[LoginSession]] = relationship(back_populates="user", cascade="all, delete-orphan")

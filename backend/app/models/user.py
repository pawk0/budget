from typing import TYPE_CHECKING, Optional

from sqlalchemy import Column, ForeignKey, Integer
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from .bank_account import AccountGroup, BankAccount
    from .currency import Currency
    from .expense import Expense, ExpenseItem, ExpensePaymentSplit
    from .income import Income, IncomeCategory
    from .liability import Liability, LiabilityCategory
    from .product import Product, ProductCategory
    from .shop import Shop
    from .tag import Tag
    from .transfer import Transfer

class User(SQLModel, table=True):
    __tablename__ = "users"
    id: Optional[int] = Field(default=None, primary_key=True)
    login: str = Field(min_length=3, max_length=50, unique=True, nullable=False, description="User login")
    password_hash: str = Field(max_length=255, nullable=False, description="Hashed user password")
    # allow SQLAlchemy to create the constraint after both tables exist and drop it appropriately.
    base_currency_id: Optional[int] = Field(
        sa_column=Column(
            Integer,
            ForeignKey(
                "currencies.id",
                name="fk_user_base_currency_id",
                ondelete="SET NULL",
                use_alter=True
            ),
            nullable=True
        ),
        description="User's base currency"
    )
    # Relationships:
    base_currency: Optional["Currency"] = Relationship(  # only base currency
        sa_relationship_kwargs={
            "foreign_keys": "[User.base_currency_id]",
            "primaryjoin": "User.base_currency_id == Currency.id",
            "uselist": False,
        },
        passive_deletes="all"
    )
    currencies: list["Currency"] = Relationship(
        back_populates="user",  # list of all User's currencies
        sa_relationship_kwargs={
            "foreign_keys": "[Currency.user_id]",
            "primaryjoin": "User.id == Currency.user_id",
        },
        cascade_delete=True,
        passive_deletes=False
    )
    product_categories: list["ProductCategory"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete categories when user is deleted
        passive_deletes=False
    )
    products: list["Product"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete products when user is deleted
        passive_deletes=False
    )
    shops: list["Shop"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete shops when user is deleted
        passive_deletes=False
    )
    account_groups: list["AccountGroup"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete groups when user is deleted
        passive_deletes=False
    )
    bank_accounts: list["BankAccount"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete accounts when user is deleted
        passive_deletes=False
    )
    income_categories: list["IncomeCategory"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete income categories when user is deleted
        passive_deletes=False
    )
    incomes: list["Income"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete incomes when user is deleted
        passive_deletes=False
    )
    transfers: list["Transfer"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete transfers when user is deleted
        passive_deletes=False
    )
    expenses: list["Expense"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete expenses when user is deleted
        passive_deletes=False
    )
    expense_items: list["ExpenseItem"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete expense items when user is deleted
        passive_deletes=False
    )
    expense_payment_splits: list["ExpensePaymentSplit"] = Relationship(
        back_populates="user",
        cascade_delete=True,
        passive_deletes=False
    )
    tags: list["Tag"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete tags when user is deleted
        passive_deletes=False
    )
    liability_categories: list["LiabilityCategory"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete categories when user is deleted
        passive_deletes=False
    )
    liabilities: list["Liability"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete liabilities when user is deleted
        passive_deletes=False
    )

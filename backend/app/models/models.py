from typing import Optional
from datetime import datetime
from decimal import Decimal
from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import UniqueConstraint

from backend.app.utils import utcnow


# TODO: indexes


# ---------------------------
# Users & Related Entities
# ---------------------------
class User(SQLModel, table=True):
    __tablename__ = "users"
    id: Optional[int] = Field(default=None, primary_key=True)
    login: str = Field(min_length=3, max_length=20, unique=True, nullable=False, description="User login")
    password_hash: str = Field(max_length=255, nullable=False, description="Hashed user password")
    base_currency_id: Optional[int] = Field(default=None, foreign_key="currencies.id", nullable=True,
                                            description="User's base currency")
    created_at: datetime = Field(default_factory=utcnow, nullable=False,
                                 description="User account creation date")

    # Relationships:
    base_currency: Optional["Currency"] = Relationship(  # only base currency
        sa_relationship_kwargs={
            "foreign_keys": "[User.base_currency_id]",
            "primaryjoin": "User.base_currency_id == Currency.id",
            "uselist": False
        }
    )
    currencies: list["Currency"] = Relationship(
        back_populates="user",  # list of all User's currencies
        sa_relationship_kwargs={
            "foreign_keys": "[Currency.user_id]",  # Specify that this relationship uses Currency.user_id
            "primaryjoin": "User.id == Currency.user_id",
            "cascade": "all, delete-orphan"  # Delete currencies when user is deleted
        }
    )
    product_categories: list["ProductCategory"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete categories when user is deleted
    )
    products: list["Product"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete products when user is deleted
    )
    shops: list["Shop"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete shops when user is deleted
    )
    account_groups: list["AccountGroup"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete groups when user is deleted
    )
    bank_accounts: list["BankAccount"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete accounts when user is deleted
    )
    cards: list["Card"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete cards when user is deleted
    )
    income_categories: list["IncomeCategory"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete income categories when user is deleted
    )
    incomes: list["Income"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete incomes when user is deleted
    )
    transfers: list["Transfer"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete transfers when user is deleted
    )
    expenses: list["Expense"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete expenses when user is deleted
    )
    expense_items: list["ExpenseItem"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete expense items when user is deleted
    )
    tags: list["Tag"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete tags when user is deleted
    )
    income_tags: list["IncomeTag"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )
    transfer_tags: list["TransferTag"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )
    expense_tags: list["ExpenseTag"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )
    expense_payment_splits: list["ExpensePaymentSplit"] = Relationship(
        back_populates="user",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )


# ---------------------------
# Currencies
# ---------------------------

class Currency(SQLModel, table=True):
    __tablename__ = "currencies"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    name: str = Field(min_length=3, max_length=20, nullable=False, description="Currency name")
    iso_code: str = Field(min_length=3, max_length=3, nullable=False, description="ISO currency code (e.g., USD, EUR)")
    exchange_rate: Decimal = Field(default=Decimal("1.0"), max_digits=15, decimal_places=8, nullable=False,
                                   description="Latest exchange rate to base currency")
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
    bank_accounts: list["BankAccount"] = Relationship(  # Delete Account user associated currency is deleted
        back_populates="currency",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )
    incomes: list["Income"] = Relationship(  # Delete Income user associated currency is deleted
        back_populates="transaction_currency",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )
    expenses: list["Expense"] = Relationship(  # Delete Expense when associated currency is deleted
        back_populates="transaction_currency",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}
    )


# ---------------------------
# Product Categories & Products
# ---------------------------

class ProductCategory(SQLModel, table=True):
    __tablename__ = "product_categories"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Category name")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_product_category_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="product_categories")
    products: list["Product"] = Relationship(
        back_populates="product_category",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete products when category is deleted
    )


class Product(SQLModel, table=True):
    __tablename__ = "products"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    name: str = Field(min_length=3, max_length=50, nullable=False, description="Product name")
    barcode: str = Field(min_length=3, max_length=50, nullable=False, description="Product barcode")
    product_category_id: int = Field(foreign_key="product_categories.id", nullable=False,
                                     description="Reference to product category")
    package_size: Decimal = Field(default=Decimal("1.0"), max_digits=10, decimal_places=4, nullable=False,
                                  description="Size of a single unit (e.g., 1.5 liters/kg per item)")
    unit: str = Field(max_length=10, nullable=False, description="Unit of measurement (e.g., L, kg, pcs)")

    __table_args__ = (
        # A product is unique per user if it has the same name, package size and unit
        UniqueConstraint("user_id", "name", "package_size", "unit", name="uq_product_user_name_size_unit"),
        # A product is unique per user if it has the same barcode, package size and unit
        UniqueConstraint("user_id", "barcode", "package_size", "unit", name="uq_product_user_barcode_size_unit"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="products")
    product_category: "ProductCategory" = Relationship(back_populates="products")
    expense_items: list["ExpenseItem"] = Relationship(back_populates="product")


# ---------------------------
# Shops
# ---------------------------

class Shop(SQLModel, table=True):
    __tablename__ = "shops"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Shop name")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_shop_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="shops")
    expenses: list["Expense"] = Relationship(
        back_populates="shop",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete expenses when shop is deleted
    )


# ---------------------------
# Account Groups
# ---------------------------

class AccountGroup(SQLModel, table=True):
    __tablename__ = "account_groups"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Account group name")
    note: Optional[str] = Field(default=None, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_account_group_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="account_groups")
    bank_accounts: list["BankAccount"] = Relationship(
        back_populates="account_group",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete accounts when group is deleted
    )


# ---------------------------
# Bank Accounts & Cards
# ---------------------------

# By design, one Bank Account may have only one card.
class BankAccount(SQLModel, table=True):
    __tablename__ = "bank_accounts"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    account_group_id: int = Field(foreign_key="account_groups.id", nullable=False,
                                  description="Associated account group")
    currency_id: int = Field(foreign_key="currencies.id", nullable=False,
                             description="Currency of the bank account")
    name: str = Field(min_length=3, max_length=50, nullable=False, description="Bank account name")
    note: Optional[str] = Field(default=None, description="Additional notes")
    include_in_total: bool = Field(default=True, nullable=False, description="Include in total calculations")
    is_visible: bool = Field(default=True, nullable=False, description="Visibility status of the account")
    created_at: datetime = Field(default_factory=utcnow, nullable=False,
                                 description="Account creation date")
    closed_at: Optional[datetime] = Field(default=None, description="Account closure date")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_bank_account_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="bank_accounts")
    account_group: "AccountGroup" = Relationship(back_populates="bank_accounts")
    currency: "Currency" = Relationship(back_populates="bank_accounts")
    card: Optional["Card"] = Relationship(
        back_populates="bank_account",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete card when account is deleted
    )
    incomes: list["Income"] = Relationship(
        back_populates="bank_account",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete incomes when account is deleted
    )
    transfers_from: list['Transfer'] = Relationship(
        back_populates='from_account',
        sa_relationship_kwargs={
            "foreign_keys": '[Transfer.from_account_id]',
            "primaryjoin": "BankAccount.id == Transfer.from_account_id",
            "cascade": "all, delete-orphan"  # Delete outgoing transfers when account is deleted
        }
    )
    transfers_to: list['Transfer'] = Relationship(
        back_populates='to_account',
        sa_relationship_kwargs={
            "foreign_keys": '[Transfer.to_account_id]',
            "primaryjoin": "BankAccount.id == Transfer.to_account_id",
            "cascade": "all, delete-orphan"  # Delete incoming transfers when account is deleted
        }
    )
    expense_payment_splits: list["ExpensePaymentSplit"] = Relationship(
        back_populates="bank_account",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete splits when account is deleted
    )


class Card(SQLModel, table=True):
    __tablename__ = "cards"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    bank_account_id: int = Field(foreign_key="bank_accounts.id", nullable=False, description="Linked bank account")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Card name")
    last_four_digits: str = Field(min_length=4, max_length=4, nullable=False, description="Last 4 digits of the card")
    note: Optional[str] = Field(default=None, description="Additional notes")
    created_at: datetime = Field(default_factory=utcnow, nullable=False)
    closed_at: Optional[datetime] = Field(default=None, description="Card closure date")

    __table_args__ = (
        UniqueConstraint("user_id", "last_four_digits", name="uq_card_user_last_four_digits"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="cards")
    bank_account: "BankAccount" = Relationship(back_populates="card")


# ---------------------------
# Incomes & Related Tables
# ---------------------------

class IncomeCategory(SQLModel, table=True):
    __tablename__ = "income_categories"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Category name (e.g., Salary, Gift)")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_income_category_user_name"),
    )

    # Relationships:
    user: User = Relationship(back_populates="income_categories")
    incomes: list["Income"] = Relationship(
        back_populates="income_category",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete incomes when category is deleted
    )


class Income(SQLModel, table=True):
    __tablename__ = "incomes"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    bank_account_id: int = Field(foreign_key="bank_accounts.id", nullable=False,
                                 description="Bank account credited for the income")
    income_category_id: int = Field(foreign_key="income_categories.id", nullable=False, description="Income category")
    transaction_currency_id: int = Field(foreign_key="currencies.id", nullable=False,
                                         description="Currency of the income")
    amount_in_transaction_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                    description="Income amount in currency of the income")
    amount_in_user_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                             description="Income amount in user base currency")
    amount_in_bank_account_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                     description="Income amount in bank account currency")
    income_date: datetime = Field(default_factory=utcnow, nullable=False,
                                  description="Date the income was received")
    note: Optional[str] = Field(default=None, description="Additional notes")

    # Relationships:
    user: "User" = Relationship(back_populates="incomes")
    bank_account: "BankAccount" = Relationship(back_populates="incomes")
    income_category: "IncomeCategory" = Relationship(back_populates="incomes")
    transaction_currency: "Currency" = Relationship(back_populates="incomes")
    income_tags: list["IncomeTag"] = Relationship(
        back_populates="income",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete tags when income is deleted
    )


class IncomeTag(SQLModel, table=True):
    __tablename__ = "income_tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False)
    income_id: int = Field(foreign_key="incomes.id", nullable=False, description="Reference to the income transaction")
    tag_id: int = Field(foreign_key="tags.id", nullable=False, description="Reference to the tag")
    tagged_at: datetime = Field(default_factory=utcnow, nullable=False,
                                description="Timestamp when the tag was applied to the income")

    __table_args__ = (
        UniqueConstraint("income_id", "tag_id", name="uq_income_tag_incomeid_tagid"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="income_tags")
    income: "Income" = Relationship(back_populates="income_tags")
    tag: "Tag" = Relationship(back_populates="income_tags")


# ---------------------------
# Transfers & Related Tables
# ---------------------------

class Transfer(SQLModel, table=True):
    __tablename__ = "transfers"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    from_account_id: int = Field(foreign_key="bank_accounts.id", nullable=False, description="Source bank account")
    to_account_id: int = Field(foreign_key="bank_accounts.id", nullable=False, description="Destination bank account")
    amount_from: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                 description="Amount deducted from source account (in source account currency)")
    amount_to: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                               description="Amount credited to destination account (in destination account currency)")
    amount_user_base: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                      description="Amount in user's base currency")
    transfer_date: datetime = Field(default_factory=utcnow, nullable=False,
                                    description="Transfer creation timestamp")
    note: Optional[str] = Field(default=None, description="Additional notes")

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
    transfer_tags: list["TransferTag"] = Relationship(
        back_populates="transfer",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete tags when transfer is deleted
    )


class TransferTag(SQLModel, table=True):
    __tablename__ = "transfer_tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False)
    transfer_id: int = Field(foreign_key="transfers.id", nullable=False,
                             description="Reference to the transfer transaction")
    tag_id: int = Field(foreign_key="tags.id", nullable=False, description="Reference to the tag")
    tagged_at: datetime = Field(default_factory=utcnow, nullable=False,
                                description="Timestamp when the tag was applied to the transfer")

    __table_args__ = (
        UniqueConstraint("transfer_id", "tag_id", name="uq_transfer_tag_transferid_tagid"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="transfer_tags")
    transfer: "Transfer" = Relationship(back_populates="transfer_tags")
    tag: "Tag" = Relationship(back_populates="transfer_tags")


# ---------------------------
# Expenses & Expense Splits/Items/Tags
# ---------------------------

class Expense(SQLModel, table=True):
    __tablename__ = "expenses"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    shop_id: int = Field(foreign_key="shops.id", nullable=False, description="Shop where the expense occurred")
    transaction_currency_id: int = Field(foreign_key="currencies.id", nullable=False,
                                         description="Currency of the expense")
    total_amount: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                  description="Total amount in transaction currency (e.g., USD)")
    amount_in_user_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                             description="Total amount in user's base currency (e.g., EUR)")
    expense_date: datetime = Field(default_factory=utcnow, nullable=False,
                                   description="Date of the expense")
    note: Optional[str] = Field(default=None, description="Additional notes")

    # Relationships
    user: "User" = Relationship(back_populates="expenses")
    shop: "Shop" = Relationship(back_populates="expenses")
    transaction_currency: "Currency" = Relationship(back_populates="expenses")
    expense_items: list["ExpenseItem"] = Relationship(
        back_populates="expense",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete items when expense is deleted
    )
    expense_payment_splits: list["ExpensePaymentSplit"] = Relationship(
        back_populates="expense",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete splits when expense is deleted
    )
    expense_tags: list["ExpenseTag"] = Relationship(
        back_populates="expense",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete tags when expense is deleted
    )


class ExpensePaymentSplit(SQLModel, table=True):
    __tablename__ = "expense_payment_splits"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False)
    expense_id: int = Field(foreign_key="expenses.id", nullable=False)
    bank_account_id: int = Field(foreign_key="bank_accounts.id", nullable=False)
    amount_in_transaction_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                    description="Split amount in transaction currency")
    amount_in_account_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                description="Split amount in bank account's currency")
    amount_in_user_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                             description="Split amount in user's base currency")

    # Relationships
    user: "User" = Relationship(back_populates="expense_payment_splits")
    expense: "Expense" = Relationship(back_populates="expense_payment_splits")
    bank_account: "BankAccount" = Relationship(back_populates="expense_payment_splits")


class ExpenseItem(SQLModel, table=True):
    __tablename__ = "expense_items"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    expense_id: int = Field(foreign_key="expenses.id", nullable=False, description="Associated expense")
    product_id: int = Field(foreign_key="products.id", nullable=False, description="Purchased product")
    quantity: Decimal = Field(max_digits=10, decimal_places=4, nullable=False,
                              description="Quantity of the product purchased")
    unit_price: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                description="Unit price of the product in expense currency")
    total_price: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                 description="Total price (quantity * unit_price)")

    __table_args__ = (
        UniqueConstraint("expense_id", "product_id", name="uq_expense_item_expense_product"),
    )

    # Relationships
    user: "User" = Relationship(back_populates="expense_items")
    expense: "Expense" = Relationship(back_populates="expense_items")
    product: "Product" = Relationship(back_populates="expense_items")


class ExpenseTag(SQLModel, table=True):
    __tablename__ = "expense_tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False)
    expense_id: int = Field(foreign_key="expenses.id", nullable=False,
                            description="Reference to the expense transaction")
    tag_id: int = Field(foreign_key="tags.id", nullable=False, description="Reference to the tag")
    tagged_at: datetime = Field(default_factory=utcnow, nullable=False,
                                description="Timestamp when the tag was applied to the expense")

    __table_args__ = (
        UniqueConstraint("expense_id", "tag_id", name="uq_expense_tag_expenseid_tagid"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="expense_tags")
    expense: "Expense" = Relationship(back_populates="expense_tags")
    tag: "Tag" = Relationship(back_populates="expense_tags")


# ---------------------------
# Tags
# ---------------------------

class Tag(SQLModel, table=True):
    __tablename__ = "tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, description="Owner")
    name: str = Field(min_length=1, max_length=30, nullable=False, description="Tag name (e.g., 'Groceries', 'Tax')")
    created_at: datetime = Field(default_factory=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_tag_user_name"),
    )

    # Relationships
    user: "User" = Relationship(back_populates="tags")
    income_tags: list[IncomeTag] = Relationship(
        back_populates="tag",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete associations when tag is deleted
    )
    transfer_tags: list[TransferTag] = Relationship(
        back_populates="tag",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete associations when tag is deleted
    )
    expense_tags: list[ExpenseTag] = Relationship(
        back_populates="tag",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"}  # Delete associations when tag is deleted
    )

# ---------------------------
# End of Models
# ---------------------------

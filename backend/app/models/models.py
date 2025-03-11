from typing import Optional
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP

from pydantic import computed_field
from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import UniqueConstraint, Index, text, Column, Integer, ForeignKey

from ..utils import utcnow


# TODO: indexes
# TODO: Currency `note` field
# TODO: Computed field price/unit (Price/liter or price/kg)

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
    tags: list["Tag"] = Relationship(
        back_populates="user",
        cascade_delete=True,  # Delete tags when user is deleted
        passive_deletes=False
    )
    income_tags: list["IncomeTag"] = Relationship(
        back_populates="user",
        cascade_delete=True,
        passive_deletes=False
    )
    transfer_tags: list["TransferTag"] = Relationship(
        back_populates="user",
        cascade_delete=True,
        passive_deletes=False
    )
    expense_tags: list["ExpenseTag"] = Relationship(
        back_populates="user",
        cascade_delete=True,
        passive_deletes=False
    )
    expense_payment_splits: list["ExpensePaymentSplit"] = Relationship(
        back_populates="user",
        cascade_delete=True,
        passive_deletes=False
    )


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


class ProductCategory(SQLModel, table=True):
    __tablename__ = "product_categories"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Category name")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_product_category_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="product_categories")
    products: list["Product"] = Relationship(back_populates="product_category", passive_deletes="all")


class Product(SQLModel, table=True):
    __tablename__ = "products"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=100, nullable=False, description="Product name")
    barcode: Optional[str] = Field(min_length=3, max_length=50, nullable=True, default=None,
                                   description="Product barcode")
    product_category_id: int = Field(foreign_key="product_categories.id", nullable=False, ondelete="RESTRICT",
                                     description="Reference to product category")
    package_size: Decimal = Field(default=Decimal("1.0"), max_digits=10, decimal_places=4, nullable=False,
                                  description="Size of a single unit (e.g., 1.5 liters/kg per item)")
    unit: str = Field(max_length=10, nullable=False, description="Unit of measurement (e.g., L, kg, pcs)")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        # A product is unique per user if it has the same name, package size and unit
        UniqueConstraint("user_id", "name", "package_size", "unit", name="uq_product_user_name_size_unit"),
        # A product is unique per user if it has the same barcode, package size and unit
        Index(
            "uq_product_user_barcode_size_unit",
            "user_id", "barcode", "package_size", "unit",
            unique=True,
            sqlite_where=text("barcode IS NOT NULL")
        ),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="products")
    product_category: "ProductCategory" = Relationship(back_populates="products")
    expense_items: list["ExpenseItem"] = Relationship(back_populates="product", passive_deletes="all")


class Shop(SQLModel, table=True):
    __tablename__ = "shops"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=50, nullable=False, description="Shop name")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_shop_user_name"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="shops")
    expenses: list["Expense"] = Relationship(
        back_populates="shop", passive_deletes="all"
    )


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

    # @computed_field
    # @property
    # def total_balance_in_user_currency(self) -> Decimal:  # TODO: Tests
    #     balance = Decimal(0)
    #
    #     for account in self.bank_accounts:
    #         # TODO: consider if bank accounts with is_included_in_total=false should be included
    #         if account.is_included_in_total:
    #             balance += account.balance_in_user_currency
    #
    #     return balance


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
    def balance(self) -> Decimal:  # TODO: Tests balance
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
    def balance_in_user_currency(self) -> Decimal:  # TODO: Tests
        balance = self.balance

        if self.currency_id != self.user.base_currency_id:
            value = balance * self.currency.exchange_rate
            return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

        return balance


class IncomeCategory(SQLModel, table=True):
    __tablename__ = "income_categories"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Category name (e.g., Salary, Gift)")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_income_category_user_name"),
    )

    # Relationships:
    user: User = Relationship(back_populates="income_categories")
    incomes: list["Income"] = Relationship(
        back_populates="income_category", passive_deletes="all")


class Income(SQLModel, table=True):
    __tablename__ = "incomes"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    bank_account_id: int = Field(foreign_key="bank_accounts.id", nullable=False, ondelete="RESTRICT",
                                 description="Bank account credited for the income")
    income_category_id: int = Field(foreign_key="income_categories.id", nullable=False, ondelete="RESTRICT",
                                    description="Income category")
    transaction_currency_id: int = Field(foreign_key="currencies.id", nullable=False, ondelete="RESTRICT",
                                         description="Currency of the income")
    amount_in_transaction_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                    description="Income amount in currency of the income")
    amount_in_bank_account_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                     description="Income amount in bank account currency")
    income_date: datetime = Field(default_factory=utcnow, nullable=False,
                                  description="Date the income was received")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    # Relationships:
    user: "User" = Relationship(back_populates="incomes")
    bank_account: "BankAccount" = Relationship(back_populates="incomes")
    income_category: "IncomeCategory" = Relationship(back_populates="incomes")
    transaction_currency: "Currency" = Relationship(back_populates="incomes")
    income_tags: list["IncomeTag"] = Relationship(
        back_populates="income",
        cascade_delete=True,  # Delete tag associations when income is deleted
        passive_deletes=False
    )

    @computed_field
    @property
    def amount_in_user_currency(self) -> Decimal:  # Total amount in user's base currency (e.g., PLN)
        if self.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        if self.bank_account.currency_id == self.user.base_currency_id:
            return self.amount_in_bank_account_currency

        value = self.amount_in_transaction_currency / self.transaction_currency.exchange_rate  # amount / EURPLN rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


class IncomeTag(SQLModel, table=True):
    __tablename__ = "income_tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE")
    income_id: int = Field(foreign_key="incomes.id", nullable=False, ondelete="CASCADE",
                           description="Reference to the income transaction")
    tag_id: int = Field(foreign_key="tags.id", nullable=False, ondelete="CASCADE", description="Reference to the tag")
    tagged_at: datetime = Field(default_factory=utcnow, nullable=False,
                                description="Timestamp when the tag was applied to the income")

    __table_args__ = (
        UniqueConstraint("income_id", "tag_id", name="uq_income_tag_incomeid_tagid"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="income_tags")
    income: "Income" = Relationship(back_populates="income_tags")
    tag: "Tag" = Relationship(back_populates="income_tags")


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
    transfer_date: datetime = Field(default_factory=utcnow, nullable=False,
                                    description="Transfer creation timestamp")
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
    transfer_tags: list["TransferTag"] = Relationship(
        back_populates="transfer",
        cascade_delete=True,  # Delete tag associations when transfer is deleted
        passive_deletes=False
    )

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


class TransferTag(SQLModel, table=True):
    __tablename__ = "transfer_tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE")
    transfer_id: int = Field(foreign_key="transfers.id", nullable=False, ondelete="CASCADE",
                             description="Reference to the transfer transaction")
    tag_id: int = Field(foreign_key="tags.id", nullable=False, ondelete="CASCADE", description="Reference to the tag")
    tagged_at: datetime = Field(default_factory=utcnow, nullable=False,
                                description="Timestamp when the tag was applied to the transfer")

    __table_args__ = (
        UniqueConstraint("transfer_id", "tag_id", name="uq_transfer_tag_transferid_tagid"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="transfer_tags")
    transfer: "Transfer" = Relationship(back_populates="transfer_tags")
    tag: "Tag" = Relationship(back_populates="transfer_tags")


class Expense(SQLModel, table=True):
    __tablename__ = "expenses"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    shop_id: int = Field(foreign_key="shops.id", nullable=False, ondelete="RESTRICT",
                         description="Shop where the expense occurred")
    transaction_currency_id: int = Field(foreign_key="currencies.id", nullable=False, ondelete="RESTRICT",
                                         description="Currency of the expense")
    expense_date: datetime = Field(default_factory=utcnow, nullable=False,
                                   description="Date of the expense")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    # Relationships
    user: "User" = Relationship(back_populates="expenses")
    shop: "Shop" = Relationship(back_populates="expenses")
    transaction_currency: "Currency" = Relationship(back_populates="expenses")
    expense_items: list["ExpenseItem"] = Relationship(
        back_populates="expense",
        cascade_delete=True,  # Delete items when expense is deleted
        passive_deletes=False
    )
    expense_payment_splits: list["ExpensePaymentSplit"] = Relationship(
        back_populates="expense",
        cascade_delete=True,  # Delete splits when expense is deleted
        passive_deletes=False
    )
    expense_tags: list["ExpenseTag"] = Relationship(
        back_populates="expense",
        cascade_delete=True,  # Delete tag associations when expense is deleted
        passive_deletes=False
    )

    @computed_field
    @property
    def amount_in_transaction_currency(self) -> Decimal:
        """
        Compute the total amount in transaction currency for this expense.
        This is calculated by summing the amounts from the associated payment splits.
        If no splits are found, it falls back to summing the total price from expense items.
        They are expected to be equal when both exist.
        """
        if len(self.expense_payment_splits) > 0:
            total = sum(
                (split.amount_in_transaction_currency for split in self.expense_payment_splits),
                Decimal("0.00")
            )
        else:
            total = sum(
                (item.total_price for item in self.expense_items),
                Decimal("0.00")
            )
        return total.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def amount_in_user_currency(self) -> Decimal:
        if self.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        value = self.amount_in_transaction_currency / self.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


class ExpensePaymentSplit(SQLModel, table=True):
    __tablename__ = "expense_payment_splits"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE")
    expense_id: int = Field(foreign_key="expenses.id", nullable=False, ondelete="CASCADE")
    bank_account_id: int = Field(foreign_key="bank_accounts.id", ondelete="RESTRICT", nullable=False)
    amount_in_transaction_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                    description="Split amount in transaction currency")
    amount_in_bank_account_currency: Decimal = Field(max_digits=15, decimal_places=2, nullable=False,
                                                     description="Split amount in bank account's currency")

    # Relationships
    user: "User" = Relationship(back_populates="expense_payment_splits")
    expense: "Expense" = Relationship(back_populates="expense_payment_splits")
    bank_account: "BankAccount" = Relationship(back_populates="expense_payment_splits")

    @computed_field
    @property
    def amount_in_user_currency(self) -> Decimal:  # Split amount in user's base currency
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.amount_in_transaction_currency

        if self.bank_account.currency_id == self.user.base_currency_id:
            return self.amount_in_bank_account_currency

        # amount / EURPLN rate
        value = self.amount_in_transaction_currency / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


class ExpenseItem(SQLModel, table=True):
    __tablename__ = "expense_items"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    expense_id: int = Field(foreign_key="expenses.id", nullable=False, ondelete="CASCADE",
                            description="Associated expense")
    product_id: int = Field(foreign_key="products.id", nullable=False, ondelete="RESTRICT",
                            description="Purchased product")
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

    @computed_field
    @property
    def unit_price_in_user_currency(self) -> Decimal:
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.unit_price

        value = self.unit_price / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)

    @computed_field
    @property
    def total_price_in_user_currency(self) -> Decimal:
        if self.expense.transaction_currency_id == self.user.base_currency_id:
            return self.total_price

        value = self.total_price / self.expense.transaction_currency.exchange_rate
        return value.quantize(Decimal("0.00"), rounding=ROUND_HALF_UP)


class ExpenseTag(SQLModel, table=True):
    __tablename__ = "expense_tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE")
    expense_id: int = Field(foreign_key="expenses.id", nullable=False, ondelete="CASCADE",
                            description="Reference to the expense transaction")
    tag_id: int = Field(foreign_key="tags.id", nullable=False, ondelete="CASCADE", description="Reference to the tag")
    tagged_at: datetime = Field(default_factory=utcnow, nullable=False,
                                description="Timestamp when the tag was applied to the expense")

    __table_args__ = (
        UniqueConstraint("expense_id", "tag_id", name="uq_expense_tag_expenseid_tagid"),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="expense_tags")
    expense: "Expense" = Relationship(back_populates="expense_tags")
    tag: "Tag" = Relationship(back_populates="expense_tags")


class Tag(SQLModel, table=True):
    __tablename__ = "tags"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=1, max_length=30, nullable=False, description="Tag name (e.g., 'Groceries', 'Tax')")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_tag_user_name"),
    )

    # Relationships
    user: "User" = Relationship(back_populates="tags")
    income_tags: list[IncomeTag] = Relationship(
        back_populates="tag",
        cascade_delete=True,  # Delete associations when tag is deleted
        passive_deletes=False
    )
    transfer_tags: list[TransferTag] = Relationship(
        back_populates="tag",
        cascade_delete=True,  # Delete associations when tag is deleted
        passive_deletes=False
    )
    expense_tags: list[ExpenseTag] = Relationship(
        back_populates="tag",
        cascade_delete=True,  # Delete associations when tag is deleted
        passive_deletes=False
    )

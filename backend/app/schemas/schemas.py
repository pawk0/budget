from datetime import datetime
from decimal import Decimal
from typing import Optional, Annotated
from pydantic import BaseModel, Field, ConfigDict

MONETARY_FIELD = Annotated[Decimal, Field(max_digits=15, decimal_places=2)]
OPTIONAL_MONETARY_FIELD = Annotated[Optional[Decimal], Field(max_digits=15, decimal_places=2)]


# ---------------------------
# Base Models
# ---------------------------

class BaseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------------------------
# User Schemas
# ---------------------------

class UserBase(BaseSchema):
    login: Annotated[str, Field(min_length=3, max_length=20)]


class UserCreate(UserBase):
    password: Annotated[str, Field(min_length=5, max_length=255)]


class UserResponse(UserBase):
    id: int
    base_currency_id: int
    created_at: datetime


class UserUpdate(BaseSchema):
    login: Annotated[Optional[str], Field(min_length=3, max_length=20)] = None
    password: Annotated[Optional[str], Field(min_length=5, max_length=255)] = None


# ---------------------------
# Currency Schemas
# ---------------------------

class CurrencyBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=20)]
    iso_code: Annotated[str, Field(min_length=3, max_length=3, pattern="^[A-Z]{3}$")]
    exchange_rate: Annotated[Decimal, Field(max_digits=15, decimal_places=8, gt=0)] = Decimal("1.0")


class CurrencyCreate(CurrencyBase):
    pass


class CurrencyResponse(CurrencyBase):
    id: int
    user_id: int
    updated_at: datetime


class CurrencyUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=20)] = None
    iso_code: Annotated[Optional[str], Field(min_length=3, max_length=3, pattern="^[A-Z]{3}$")] = None
    exchange_rate: Annotated[Optional[Decimal], Field(max_digits=15, decimal_places=8, gt=0)] = None


# ---------------------------
# Product Category Schemas
# ---------------------------

class ProductCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]


class ProductCategoryCreate(ProductCategoryBase):
    pass


class ProductCategoryResponse(ProductCategoryBase):
    id: int
    user_id: int


class ProductCategoryUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None


# ---------------------------
# Product Schemas
# ---------------------------

class ProductBase(BaseSchema):
    name: Annotated[str, Field(
        min_length=3,
        max_length=50,
        description="Product name (can be same for different package sizes)"
    )]
    barcode: Annotated[str, Field(
        min_length=3,
        max_length=50,
        description="Product barcode (can be same for different package sizes)"
    )]
    product_category_id: Annotated[int, Field(
        description="Reference to product category"
    )]
    package_size: Annotated[Decimal, Field(
        max_digits=10,
        decimal_places=4,
        gt=0,
        description="Size of a single unit (e.g., 1.5 for 1.5L milk)"
    )] = Decimal("1.0")
    unit: Annotated[str, Field(
        max_length=10,
        description="Unit of measurement (e.g., L, kg, pcs)"
    )]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Milk",
                "barcode": "5901234123457",
                "product_category_id": 1,
                "package_size": 1.5,
                "unit": "L"
            }
        }
    )


class ProductCreate(ProductBase):
    pass


class ProductResponse(ProductBase):
    id: int
    user_id: int


class ProductUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(
        min_length=3,
        max_length=50,
        description="Product name (can be same for different package sizes)"
    )] = None
    barcode: Annotated[Optional[str], Field(
        min_length=3,
        max_length=50,
        description="Product barcode (can be same for different package sizes)"
    )] = None
    product_category_id: Optional[int] = None
    package_size: Annotated[Optional[Decimal], Field(
        max_digits=10,
        decimal_places=4,
        gt=0,
        description="Size of a single unit (e.g., 1.5 for 1.5L milk)"
    )] = None
    unit: Annotated[Optional[str], Field(
        max_length=10,
        description="Unit of measurement (e.g., L, kg, pcs)"
    )] = None


# ---------------------------
# Shop Schemas
# ---------------------------

class ShopBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]


class ShopCreate(ShopBase):
    pass


class ShopResponse(ShopBase):
    id: int
    user_id: int


class ShopUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None


# ---------------------------
# Account Group Schemas
# ---------------------------

class AccountGroupBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: Optional[str] = None


class AccountGroupCreate(AccountGroupBase):
    pass


class AccountGroupResponse(AccountGroupBase):
    id: int
    user_id: int


class AccountGroupUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None
    note: Optional[str] = None


# ---------------------------
# Bank Account Schemas
# ---------------------------

class BankAccountBase(BaseSchema):
    account_group_id: int
    currency_id: int
    name: Annotated[str, Field(min_length=3, max_length=50)]
    note: Optional[str] = None
    include_in_total: bool = True
    is_visible: bool = True


class BankAccountCreate(BankAccountBase):
    pass


class BankAccountResponse(BankAccountBase):
    id: int
    user_id: int
    created_at: datetime
    closed_at: Optional[datetime] = None


class BankAccountUpdate(BaseSchema):
    account_group_id: Optional[int] = None
    currency_id: Optional[int] = None
    name: Annotated[Optional[str], Field(min_length=3, max_length=50)] = None
    note: Optional[str] = None
    include_in_total: Optional[bool] = None
    is_visible: Optional[bool] = None
    closed_at: Optional[datetime] = None


# ---------------------------
# Card Schemas
# ---------------------------

class CardBase(BaseSchema):
    bank_account_id: int
    name: Annotated[str, Field(min_length=3, max_length=30)]
    last_four_digits: Annotated[str, Field(min_length=4, max_length=4)]
    note: Optional[str] = None


class CardCreate(CardBase):
    pass


class CardResponse(CardBase):
    id: int
    user_id: int
    created_at: datetime
    closed_at: Optional[datetime] = None


class CardUpdate(BaseSchema):
    bank_account_id: Optional[int] = None
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None
    last_four_digits: Annotated[Optional[str], Field(min_length=4, max_length=4)] = None
    note: Optional[str] = None
    closed_at: Optional[datetime] = None


# ---------------------------
# Income Category Schemas
# ---------------------------

class IncomeCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]


class IncomeCategoryCreate(IncomeCategoryBase):
    pass


class IncomeCategoryResponse(IncomeCategoryBase):
    id: int
    user_id: int


class IncomeCategoryUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=3, max_length=30)] = None


# ---------------------------
# Income Schemas
# ---------------------------

class IncomeBase(BaseSchema):
    bank_account_id: int
    income_category_id: int
    transaction_currency_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_user_currency: MONETARY_FIELD
    amount_in_bank_account_currency: MONETARY_FIELD
    income_date: datetime
    note: Optional[str] = None


class IncomeCreate(IncomeBase):
    pass


class IncomeResponse(IncomeBase):
    id: int
    user_id: int


class IncomeUpdate(BaseSchema):
    bank_account_id: Optional[int] = None
    income_category_id: Optional[int] = None
    transaction_currency_id: Optional[int] = None
    amount_in_transaction_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_user_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_bank_account_currency: OPTIONAL_MONETARY_FIELD = None
    income_date: Optional[datetime] = None
    note: Optional[str] = None


# ---------------------------
# Transfer Schemas
# ---------------------------

class TransferBase(BaseSchema):
    from_account_id: int
    to_account_id: int
    amount_from: MONETARY_FIELD
    amount_to: MONETARY_FIELD
    amount_user_base: MONETARY_FIELD
    transfer_date: datetime
    note: Optional[str] = None


class TransferCreate(TransferBase):
    pass


class TransferResponse(TransferBase):
    id: int
    user_id: int


class TransferUpdate(BaseSchema):
    from_account_id: Optional[int] = None
    to_account_id: Optional[int] = None
    amount_from: OPTIONAL_MONETARY_FIELD = None
    amount_to: OPTIONAL_MONETARY_FIELD = None
    amount_user_base: OPTIONAL_MONETARY_FIELD = None
    transfer_date: Optional[datetime] = None
    note: Optional[str] = None


# ---------------------------
# Expense Schemas
# ---------------------------

class ExpenseBase(BaseSchema):
    shop_id: int
    transaction_currency_id: int
    total_amount: MONETARY_FIELD
    amount_in_user_currency: MONETARY_FIELD
    expense_date: datetime
    note: Optional[str] = None


class ExpenseCreate(ExpenseBase):
    pass


class ExpenseResponse(ExpenseBase):
    id: int
    user_id: int


class ExpenseUpdate(BaseSchema):
    shop_id: Optional[int] = None
    transaction_currency_id: Optional[int] = None
    total_amount: OPTIONAL_MONETARY_FIELD = None
    amount_in_user_currency: OPTIONAL_MONETARY_FIELD = None
    expense_date: Optional[datetime] = None
    note: Optional[str] = None


# ---------------------------
# Expense Payment Split Schemas
# ---------------------------

class ExpensePaymentSplitBase(BaseSchema):
    expense_id: int
    bank_account_id: int
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_account_currency: MONETARY_FIELD
    amount_in_user_currency: MONETARY_FIELD


class ExpensePaymentSplitCreate(ExpensePaymentSplitBase):
    pass


class ExpensePaymentSplitResponse(ExpensePaymentSplitBase):
    id: int
    user_id: int


class ExpensePaymentSplitUpdate(BaseSchema):
    amount_in_transaction_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_account_currency: OPTIONAL_MONETARY_FIELD = None
    amount_in_user_currency: OPTIONAL_MONETARY_FIELD = None


# ---------------------------
# Expense Item Schemas
# ---------------------------

class ExpenseItemBase(BaseSchema):
    expense_id: int
    product_id: int
    quantity: Annotated[Decimal, Field(max_digits=10, decimal_places=4)]
    unit_price: MONETARY_FIELD
    total_price: MONETARY_FIELD


class ExpenseItemCreate(ExpenseItemBase):
    pass


class ExpenseItemResponse(ExpenseItemBase):
    id: int
    user_id: int


class ExpenseItemUpdate(BaseSchema):
    product_id: Optional[int] = None
    quantity: Annotated[Optional[Decimal], Field(max_digits=10, decimal_places=4)] = None
    unit_price: OPTIONAL_MONETARY_FIELD = None
    total_price: OPTIONAL_MONETARY_FIELD = None


# ---------------------------
# Tag Schemas
# ---------------------------

class TagBase(BaseSchema):
    name: Annotated[str, Field(min_length=1, max_length=30)]


class TagCreate(TagBase):
    pass


class TagResponse(TagBase):
    id: int
    user_id: int
    created_at: datetime


class TagUpdate(BaseSchema):
    name: Annotated[Optional[str], Field(min_length=1, max_length=30)] = None


# ---------------------------
# Tag Association Schemas
# ---------------------------

class TagAssociationBase(BaseSchema):
    tag_id: int


class IncomeTagCreate(TagAssociationBase):
    income_id: int


class TransferTagCreate(TagAssociationBase):
    transfer_id: int


class ExpenseTagCreate(TagAssociationBase):
    expense_id: int


class IncomeTagResponse(IncomeTagCreate):
    id: int
    income_id: int
    user_id: int
    tagged_at: datetime


class TransferTagResponse(TransferTagCreate):
    id: int
    transfer_id: int
    user_id: int
    tagged_at: datetime


class ExpenseTagResponse(ExpenseTagCreate):
    id: int
    expense_id: int
    user_id: int
    tagged_at: datetime


# ---------------------------
# Tag Association Bulk Operation Schemas
# ---------------------------

class BulkTagCreate(BaseSchema):
    tag_ids: list[int] = Field(description="List of tag IDs to associate")

class BulkIncomeTagCreate(BulkTagCreate):
    income_id: int = Field(description="Income to associate tags with")

class BulkTransferTagCreate(BulkTagCreate):
    transfer_id: int = Field(description="Transfer to associate tags with")

class BulkExpenseTagCreate(BulkTagCreate):
    expense_id: int = Field(description="Expense to associate tags with")

class TaggedTransactions(BaseSchema):
    incomes: list[IncomeResponse] = Field(default_factory=list)
    transfers: list[TransferResponse] = Field(default_factory=list)
    expenses: list[ExpenseResponse] = Field(default_factory=list)


# ---------------------------
# Authentication Schemas
# ---------------------------

class Token(BaseSchema):
    access_token: str
    token_type: str

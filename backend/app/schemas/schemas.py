from datetime import datetime
from decimal import Decimal
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict


# ---------------------------
# Base Models
# ---------------------------

class BaseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------------------------
# User Schemas
# ---------------------------

class UserBase(BaseSchema):
    login: str
    base_currency_id: int


class UserCreate(UserBase):
    password: str


class UserResponse(UserBase):
    id: int
    created_at: datetime


class UserUpdate(BaseSchema):
    login: Optional[str] = None
    base_currency_id: Optional[int] = None
    password: Optional[str] = None


# ---------------------------
# Currency Schemas
# ---------------------------

class CurrencyBase(BaseSchema):
    name: str
    iso_code: str
    exchange_rate: Decimal
    updated_at: datetime


class CurrencyCreate(CurrencyBase):
    pass


class CurrencyResponse(CurrencyBase):
    id: int
    user_id: int


class CurrencyUpdate(BaseSchema):
    name: Optional[str] = None
    iso_code: Optional[str] = None
    exchange_rate: Optional[Decimal] = None


# ---------------------------
# Product Category Schemas
# ---------------------------

class ProductCategoryBase(BaseSchema):
    name: str


class ProductCategoryCreate(ProductCategoryBase):
    pass


class ProductCategoryResponse(ProductCategoryBase):
    id: int
    user_id: int


class ProductCategoryUpdate(BaseSchema):
    name: Optional[str] = None


# ---------------------------
# Product Schemas
# ---------------------------

class ProductBase(BaseSchema):
    name: str
    barcode: str
    product_category_id: int
    package_size: Decimal = Field(default=Decimal("1.0"))
    unit: str


class ProductCreate(ProductBase):
    pass


class ProductResponse(ProductBase):
    id: int
    user_id: int


class ProductUpdate(BaseSchema):
    name: Optional[str] = None
    barcode: Optional[str] = None
    product_category_id: Optional[int] = None
    package_size: Optional[Decimal] = None
    unit: Optional[str] = None


# ---------------------------
# Shop Schemas
# ---------------------------

class ShopBase(BaseSchema):
    name: str


class ShopCreate(ShopBase):
    pass


class ShopResponse(ShopBase):
    id: int
    user_id: int


class ShopUpdate(BaseSchema):
    name: Optional[str] = None


# ---------------------------
# Account Group Schemas
# ---------------------------

class AccountGroupBase(BaseSchema):
    name: str
    note: Optional[str] = None


class AccountGroupCreate(AccountGroupBase):
    pass


class AccountGroupResponse(AccountGroupBase):
    id: int
    user_id: int


class AccountGroupUpdate(BaseSchema):
    name: Optional[str] = None
    note: Optional[str] = None


# ---------------------------
# Bank Account Schemas
# ---------------------------

class BankAccountBase(BaseSchema):
    account_group_id: int
    currency_id: int
    name: str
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
    name: Optional[str] = None
    note: Optional[str] = None
    include_in_total: Optional[bool] = None
    is_visible: Optional[bool] = None
    closed_at: Optional[datetime] = None


# ---------------------------
# Card Schemas
# ---------------------------

class CardBase(BaseSchema):
    bank_account_id: int
    name: str
    last_four_digits: str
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
    name: Optional[str] = None
    last_four_digits: Optional[str] = None
    note: Optional[str] = None
    closed_at: Optional[datetime] = None


# ---------------------------
# Income Category Schemas
# ---------------------------

class IncomeCategoryBase(BaseSchema):
    name: str


class IncomeCategoryCreate(IncomeCategoryBase):
    pass


class IncomeCategoryResponse(IncomeCategoryBase):
    id: int
    user_id: int


class IncomeCategoryUpdate(BaseSchema):
    name: Optional[str] = None


# ---------------------------
# Income Schemas
# ---------------------------

class IncomeBase(BaseSchema):
    bank_account_id: int
    income_category_id: int
    transaction_currency_id: int
    amount_in_transaction_currency: Decimal
    amount_in_user_currency: Decimal
    amount_in_bank_account_currency: Decimal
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
    amount_in_transaction_currency: Optional[Decimal] = None
    amount_in_user_currency: Optional[Decimal] = None
    amount_in_bank_account_currency: Optional[Decimal] = None
    income_date: Optional[datetime] = None
    note: Optional[str] = None


# ---------------------------
# Transfer Schemas
# ---------------------------

class TransferBase(BaseSchema):
    from_account_id: int
    to_account_id: int
    amount_from: Decimal
    amount_to: Decimal
    amount_user_base: Decimal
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
    amount_from: Optional[Decimal] = None
    amount_to: Optional[Decimal] = None
    amount_user_base: Optional[Decimal] = None
    transfer_date: Optional[datetime] = None
    note: Optional[str] = None


# ---------------------------
# Expense Schemas
# ---------------------------

class ExpenseBase(BaseSchema):
    shop_id: int
    transaction_currency_id: int
    total_amount: Decimal
    amount_in_user_currency: Decimal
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
    total_amount: Optional[Decimal] = None
    amount_in_user_currency: Optional[Decimal] = None
    expense_date: Optional[datetime] = None
    note: Optional[str] = None


# ---------------------------
# Expense Payment Split Schemas
# ---------------------------

class ExpensePaymentSplitBase(BaseSchema):
    expense_id: int
    bank_account_id: int
    amount_in_transaction_currency: Decimal
    amount_in_account_currency: Decimal
    amount_in_user_currency: Decimal


class ExpensePaymentSplitCreate(ExpensePaymentSplitBase):
    pass


class ExpensePaymentSplitResponse(ExpensePaymentSplitBase):
    id: int


class ExpensePaymentSplitUpdate(BaseSchema):
    amount_in_transaction_currency: Optional[Decimal] = None
    amount_in_account_currency: Optional[Decimal] = None
    amount_in_user_currency: Optional[Decimal] = None


# ---------------------------
# Expense Item Schemas
# ---------------------------

class ExpenseItemBase(BaseSchema):
    expense_id: int
    product_id: int
    quantity: Decimal
    unit_price: Decimal
    total_price: Decimal


class ExpenseItemCreate(ExpenseItemBase):
    pass


class ExpenseItemResponse(ExpenseItemBase):
    id: int
    user_id: int


class ExpenseItemUpdate(BaseSchema):
    product_id: Optional[int] = None
    quantity: Optional[Decimal] = None
    unit_price: Optional[Decimal] = None
    total_price: Optional[Decimal] = None


# ---------------------------
# Tag Schemas
# ---------------------------

class TagBase(BaseSchema):
    name: str


class TagCreate(TagBase):
    pass


class TagResponse(TagBase):
    id: int
    user_id: int
    created_at: datetime


class TagUpdate(BaseSchema):
    name: Optional[str] = None


# ---------------------------
# Tag Association Schemas
# ---------------------------

class TagAssociationBase(BaseSchema):
    tag_id: int
    tagged_at: datetime


class IncomeTagCreate(TagAssociationBase):
    income_id: int


class TransferTagCreate(TagAssociationBase):
    transfer_id: int


class ExpenseTagCreate(TagAssociationBase):
    expense_id: int


class IncomeTagResponse(IncomeTagCreate):
    id: int


class TransferTagResponse(TransferTagCreate):
    id: int


class ExpenseTagResponse(ExpenseTagCreate):
    id: int

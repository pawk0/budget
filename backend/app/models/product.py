from decimal import Decimal
from typing import TYPE_CHECKING, Optional

from sqlalchemy import Index, UniqueConstraint, text
from sqlmodel import Field, Relationship, SQLModel

if TYPE_CHECKING:
    from .expense import ExpenseItem
    from .liability import Liability
    from .user import User


class ProductCategory(SQLModel, table=True):
    __tablename__ = "product_categories"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=30, nullable=False, description="Category name")
    parent_id: Optional[int] = Field(
        default=None, foreign_key="product_categories.id", ondelete="RESTRICT", description="Parent category"
    )
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_product_category_user_name"),)

    # Relationships:
    user: "User" = Relationship(back_populates="product_categories")
    products: list["Product"] = Relationship(back_populates="product_category", passive_deletes="all")
    parent: Optional["ProductCategory"] = Relationship(
        back_populates="subcategories", sa_relationship_kwargs={"remote_side": "ProductCategory.id"}
    )
    subcategories: list["ProductCategory"] = Relationship(back_populates="parent")


class Product(SQLModel, table=True):
    __tablename__ = "products"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", nullable=False, ondelete="CASCADE", description="Owner")
    name: str = Field(min_length=3, max_length=100, nullable=False, description="Product name")
    barcode: Optional[str] = Field(
        min_length=3, max_length=50, nullable=True, default=None, description="Product barcode"
    )
    product_category_id: int = Field(
        foreign_key="product_categories.id",
        nullable=False,
        ondelete="RESTRICT",
        description="Reference to product category",
    )
    package_size: Decimal = Field(
        default=Decimal("1.0"),
        max_digits=10,
        decimal_places=4,
        nullable=False,
        description="Size of a single unit (e.g., 1.5 liters/kg per item)",
    )
    unit: str = Field(max_length=10, nullable=False, description="Unit of measurement (e.g., L, kg, pcs)")
    note: str = Field(default="", max_length=1000, nullable=False, description="Additional notes")

    __table_args__ = (
        # A product is unique per user if it has the same name, package size and unit
        UniqueConstraint("user_id", "name", "package_size", "unit", name="uq_product_user_name_size_unit"),
        # A product is unique per user if it has the same barcode, package size and unit
        Index(
            "uq_product_user_barcode_size_unit",
            "user_id",
            "barcode",
            "package_size",
            "unit",
            unique=True,
            sqlite_where=text("barcode IS NOT NULL"),
        ),
    )

    # Relationships:
    user: "User" = Relationship(back_populates="products")
    product_category: "ProductCategory" = Relationship(back_populates="products")
    expense_items: list["ExpenseItem"] = Relationship(back_populates="product", passive_deletes="all")
    liabilities: list["Liability"] = Relationship(back_populates="product", passive_deletes="all")

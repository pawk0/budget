from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Index, Numeric, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base

if TYPE_CHECKING:
    from .expense import ExpenseItem
    from .liability import Liability
    from .user import User


class ProductCategory(Base):
    __tablename__ = "product_categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    name: Mapped[str] = mapped_column(String(30), doc="Category name")
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("product_categories.id", ondelete="RESTRICT"), doc="Parent category"
    )
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")

    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_product_category_user_name"),)

    # Relationships:
    user: Mapped[User] = relationship(back_populates="product_categories")
    products: Mapped[list[Product]] = relationship(back_populates="product_category", passive_deletes="all")
    parent: Mapped[ProductCategory | None] = relationship(
        back_populates="subcategories", remote_side="ProductCategory.id"
    )
    subcategories: Mapped[list[ProductCategory]] = relationship(back_populates="parent")


class Product(Base):
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), doc="Owner")
    name: Mapped[str] = mapped_column(String(100), doc="Product name")
    barcode: Mapped[str | None] = mapped_column(String(50), doc="Product barcode")
    product_category_id: Mapped[int] = mapped_column(
        ForeignKey("product_categories.id", ondelete="RESTRICT"), doc="Reference to product category"
    )
    package_size: Mapped[Decimal] = mapped_column(
        Numeric(10, 4), default=Decimal("1.0"), doc="Size of a single unit (e.g., 1.5 liters/kg per item)"
    )
    unit: Mapped[str] = mapped_column(String(10), doc="Unit of measurement (e.g., L, kg, pcs)")
    note: Mapped[str] = mapped_column(String(1000), default="", doc="Additional notes")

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
    user: Mapped[User] = relationship(back_populates="products")
    product_category: Mapped[ProductCategory] = relationship(back_populates="products")
    expense_items: Mapped[list[ExpenseItem]] = relationship(back_populates="product", passive_deletes="all")
    liabilities: Mapped[list[Liability]] = relationship(back_populates="product", passive_deletes="all")

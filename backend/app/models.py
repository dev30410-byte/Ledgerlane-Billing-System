from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4
from sqlalchemy import String, Integer, Numeric, DateTime, ForeignKey, Boolean, UniqueConstraint, CheckConstraint, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

def uid():
    return str(uuid4())

def now():
    return datetime.now(timezone.utc)

class Base(DeclarativeBase):
    pass

class Identity:
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)

class Tenant(Identity):
    business_id: Mapped[str] = mapped_column(ForeignKey("businesses.id"), index=True)

class Business(Identity, Base):
    __tablename__ = "businesses"
    name: Mapped[str] = mapped_column(String(160))
    currency: Mapped[str] = mapped_column(String(3), default="INR")
    timezone: Mapped[str] = mapped_column(String(80), default="Asia/Kolkata")
    address: Mapped[str] = mapped_column(Text, default="")
    invoice_prefix: Mapped[str] = mapped_column(String(12), default="INV")
    next_invoice: Mapped[int] = mapped_column(Integer, default=1)

class Branch(Tenant, Base):
    __tablename__ = "branches"
    name: Mapped[str] = mapped_column(String(120))

class User(Tenant, Base):
    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("email"),)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254))
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(20), default="cashier")
    active: Mapped[bool] = mapped_column(Boolean, default=True)

class Customer(Tenant, Base):
    __tablename__ = "customers"
    name: Mapped[str] = mapped_column(String(160))
    phone: Mapped[str] = mapped_column(String(40), default="")
    email: Mapped[str] = mapped_column(String(254), default="")
    address: Mapped[str] = mapped_column(Text, default="")

class Category(Tenant, Base):
    __tablename__ = "categories"
    __table_args__ = (UniqueConstraint("business_id", "name"),)
    name: Mapped[str] = mapped_column(String(100))

class Product(Tenant, Base):
    __tablename__ = "products"
    __table_args__ = (UniqueConstraint("business_id", "sku"), UniqueConstraint("business_id", "barcode"),
                      CheckConstraint("stock >= 0"), CheckConstraint("selling_price >= 0 AND purchase_price >= 0"),
                      CheckConstraint("tax_rate >= 0 AND tax_rate <= 100"))
    name: Mapped[str] = mapped_column(String(160))
    sku: Mapped[str] = mapped_column(String(80))
    barcode: Mapped[str | None] = mapped_column(String(80), nullable=True)
    category_id: Mapped[str | None] = mapped_column(ForeignKey("categories.id"), nullable=True)
    image_url: Mapped[str] = mapped_column(Text, default="")
    purchase_price: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    selling_price: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    tax_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0)
    stock: Mapped[int] = mapped_column(Integer, default=0)
    low_stock: Mapped[int] = mapped_column(Integer, default=5)

class Invoice(Tenant, Base):
    __tablename__ = "invoices"
    __table_args__ = (UniqueConstraint("business_id", "number"), UniqueConstraint("business_id", "request_key"))
    branch_id: Mapped[str] = mapped_column(ForeignKey("branches.id"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    customer_id: Mapped[str | None] = mapped_column(ForeignKey("customers.id"), nullable=True)
    number: Mapped[str] = mapped_column(String(40))
    request_key: Mapped[str] = mapped_column(String(80))
    request_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    discount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    tax: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2))

class InvoiceItem(Tenant, Base):
    __tablename__ = "invoice_items"
    invoice_id: Mapped[str] = mapped_column(ForeignKey("invoices.id"), index=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    product_name: Mapped[str] = mapped_column(String(160))
    quantity: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    tax_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    net: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    tax: Mapped[Decimal] = mapped_column(Numeric(14, 2))

class Payment(Tenant, Base):
    __tablename__ = "payments"
    invoice_id: Mapped[str] = mapped_column(ForeignKey("invoices.id"), index=True)
    method: Mapped[str] = mapped_column(String(24))
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    kind: Mapped[str] = mapped_column(String(12), default="payment")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Return(Tenant, Base):
    __tablename__ = "returns"
    invoice_id: Mapped[str] = mapped_column(ForeignKey("invoices.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2))

class ReturnItem(Tenant, Base):
    __tablename__ = "return_items"
    return_id: Mapped[str] = mapped_column(ForeignKey("returns.id"))
    invoice_item_id: Mapped[str] = mapped_column(ForeignKey("invoice_items.id"))
    quantity: Mapped[int] = mapped_column(Integer)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))

class Movement(Tenant, Base):
    __tablename__ = "inventory_movements"
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"), index=True)
    quantity: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(40))
    reference_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


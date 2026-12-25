from decimal import Decimal
from typing import Annotated, Literal
from pydantic import BaseModel, Field, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Money = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
Rate = Annotated[Decimal, Field(ge=0, le=100, decimal_places=2)]
Method = Literal["cash", "upi", "card", "bank"]
Role = Literal["owner", "admin", "cashier"]

class Register(BaseModel):
    business: Name
    name: Name
    email: Annotated[str, Field(min_length=5, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")]
    password: Annotated[str, Field(min_length=10, max_length=128)]

class Login(BaseModel):
    email: str
    password: str

class ProductIn(BaseModel):
    name: Name
    sku: Annotated[str, Field(min_length=1, max_length=80)]
    barcode: str | None = Field(default=None, max_length=80)
    category_id: str | None = None
    image_url: str = Field(default="", max_length=1000)
    purchase_price: Money
    selling_price: Money
    tax_rate: Rate = Decimal(0)
    stock: int = Field(default=0, ge=0, le=10000000)
    low_stock: int = Field(default=5, ge=0, le=10000000)

class CustomerIn(BaseModel):
    name: Name
    phone: str = Field(default="", max_length=40)
    email: str = Field(default="", max_length=254)
    address: str = Field(default="", max_length=2000)

class CategoryIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]

class Line(BaseModel):
    product_id: str
    quantity: int = Field(ge=1, le=100000)

class Bill(BaseModel):
    lines: list[Line] = Field(min_length=1, max_length=100)
    customer_id: str | None = None
    discount: Money = Decimal(0)
    payment_method: Method = "cash"
    paid: Money | None = None
    request_key: str = Field(min_length=8, max_length=80)

class PaymentIn(BaseModel):
    invoice_id: str
    method: Method
    amount: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]

class ReturnLine(BaseModel):
    invoice_item_id: str
    quantity: int = Field(ge=1, le=100000)

class ReturnIn(BaseModel):
    lines: list[ReturnLine] = Field(min_length=1, max_length=100)
    method: Method

class Adjustment(BaseModel):
    product_id: str
    quantity: int = Field(ge=-10000000, le=10000000)
    reason: str = Field(min_length=1, max_length=100)

class SettingsIn(BaseModel):
    name: Name
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    timezone: str = Field(max_length=80)
    address: str = Field(default="", max_length=2000)
    invoice_prefix: str = Field(pattern=r"^[A-Z0-9]{1,12}$")

class UserIn(Register):
    role: Literal["admin", "cashier"] = "cashier"
    business: str = ""

class UserUpdate(BaseModel):
    role: Literal["admin", "cashier"]
    active: bool

class Recovery(BaseModel):
    email: str

class Reset(BaseModel):
    token: str
    password: Annotated[str, Field(min_length=10, max_length=128)]

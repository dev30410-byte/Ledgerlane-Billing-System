"""Create an isolated demonstration business. Run explicitly in development only."""
import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import uuid4
from sqlalchemy import select
from pwdlib import PasswordHash
from .db import Session
from .models import Business, Branch, User, Category, Product, Customer, Payment, Movement
from .billing import create_bill
from .schemas import Bill, Line

def seed():
    if os.getenv("APP_ENV") == "production":
        raise RuntimeError("Demo data is disabled in production")
    with Session() as db:
        if db.scalar(select(User).where(User.email == "demo@ledgerlane.local")):
            print("Demo business already exists.")
            return
        b = Business(name="The Market House", address="24 Market Street, Bengaluru", currency="INR",
                     timezone="Asia/Kolkata", invoice_prefix="MH")
        db.add(b)
        db.flush()
        db.add(Branch(business_id=b.id, name="Flagship store"))
        u = User(business_id=b.id, name="Alex Morgan", email="demo@ledgerlane.local",
                 password_hash=PasswordHash.recommended().hash("LedgerlaneDemo2026!"), role="owner")
        db.add(u)
        db.flush()
        cats = []
        for name in ["Pantry", "Beverages", "Personal care"]:
            c = Category(business_id=b.id, name=name)
            db.add(c)
            db.flush()
            cats.append(c)
        products = []
        entries = [
            ("Organic coffee", "COF-001", 420, 5, 0), ("Almond milk", "MLK-002", 180, 3, 1),
            ("Olive oil", "OIL-003", 690, 4, 0), ("Green tea", "TEA-004", 240, 42, 1),
            ("Rolled oats", "OAT-005", 210, 68, 0), ("Honey jar", "HON-006", 320, 8, 0),
            ("Hand wash", "HND-007", 150, 37, 2), ("Dark chocolate", "CHO-008", 190, 51, 0),
            ("Sparkling water", "WAT-009", 95, 2, 1), ("Basmati rice", "RCE-010", 560, 30, 0),
            ("Herbal shampoo", "SHP-011", 280, 25, 2), ("Orange juice", "JUI-012", 160, 38, 1)
        ]
        for i,(name,sku,price,stock,cat) in enumerate(entries):
            p = Product(business_id=b.id, name=name, sku=sku, barcode=f"890100000{i:04d}",
                        category_id=cats[cat].id, purchase_price=Decimal(price) * Decimal(".65"),
                        selling_price=price, tax_rate=5, stock=stock + 150, low_stock=10)
            db.add(p)
            db.flush()
            db.add(Movement(business_id=b.id, product_id=p.id, quantity=p.stock, reason="opening"))
            products.append(p)
        customers = []
        for name in ["Aarav Shah", "Meera Kapoor", "Riya Menon", "Kabir Rao", "Ananya Iyer", "Vikram Sethi", "Neha Patel", "Dev Desai"]:
            c = Customer(business_id=b.id, name=name, phone="", email="", address="")
            db.add(c)
            db.flush()
            customers.append(c)
        current = datetime.now(timezone.utc)
        for day in range(13, -1, -1):
            for n in range(3 + (day * 7 % 5)):
                picked = [products[(day + n) % 8], products[(day + n + 3) % 8]]
                data = Bill(lines=[Line(product_id=p.id, quantity=1 + (n % 3)) for p in picked],
                            customer_id=customers[(day+n) % len(customers)].id,
                            request_key=str(uuid4()), payment_method=["cash","upi","card"][n % 3])
                inv = create_bill(db, u, data)
                stamp = current - timedelta(days=day, minutes=(n+1)*13)
                inv.created_at = stamp
                for pay in db.scalars(select(Payment).where(Payment.invoice_id == inv.id)):
                    pay.created_at = stamp
        # Set representative alert levels through recorded adjustments.
        for index, target in [(0, 5), (1, 3), (2, 4), (8, 2)]:
            p = products[index]
            diff = target - p.stock
            p.stock = target
            db.add(Movement(business_id=b.id, product_id=p.id, quantity=diff, reason="stock count"))
        db.commit()
        print("Demo ready: demo@ledgerlane.local / LedgerlaneDemo2026!")

if __name__ == "__main__":
    seed()

from decimal import Decimal
import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, select, func
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient
from app.models import Base, Product, Invoice, Movement
from app.db import db_session
from app.main import app
from app.billing import calculate

@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    def session():
        with factory() as db:
            yield db
    app.dependency_overrides[db_session] = session
    with TestClient(app) as c:
        yield c, factory
    app.dependency_overrides.clear()
    engine.dispose()

def register(c, email="owner@example.com"):
    r = c.post("/api/register", json={"business":"Store", "name":"Owner", "email":email, "password":"example-password-123"})
    assert r.status_code == 201, r.text

def product(c, stock=5):
    r = c.post("/api/products", json={"name":"Coffee", "sku":"COF", "purchase_price":5,
        "selling_price":10.05, "tax_rate":5, "stock":stock, "low_stock":1})
    assert r.status_code == 201, r.text
    return r.json()["id"]

def bill(c, pid, key="request-0001", qty=2, **extra):
    return c.post("/api/invoices", json={"lines":[{"product_id":pid,"quantity":qty}],
        "discount":1, "request_key":key, "payment_method":"cash", **extra})

def test_rounding_and_discount():
    gross,tax,total,lines = calculate([(2,Decimal("10.05"),Decimal("5")), (1,Decimal("5.00"),Decimal("12"))], Decimal("1.00"))
    assert gross == Decimal("25.10")
    assert total == gross - Decimal("1.00") + tax
    assert sum(n for n,t in lines) == gross - Decimal("1.00")
    with pytest.raises(HTTPException):
        calculate([(1,Decimal("1"),Decimal("0"))], Decimal("2"))

def test_sale_idempotency_and_stock(client):
    c, factory = client
    register(c)
    pid = product(c)
    r = bill(c,pid)
    assert r.status_code == 201, r.text
    inv = r.json()
    assert inv["total"] == 20.06
    assert bill(c,pid).json()["id"] == inv["id"]
    assert bill(c,pid,qty=3).status_code == 409
    assert bill(c,pid,key="request-0002",qty=4).status_code == 409
    with factory() as db:
        assert db.get(Product,pid).stock == 3
        assert db.scalar(select(func.count()).select_from(Invoice)) == 1
        assert db.scalar(select(func.sum(Movement.quantity)).where(Movement.product_id == pid)) == 3

def test_partial_payment_and_return(client):
    c, _ = client
    register(c)
    pid = product(c)
    r = bill(c,pid,paid=5)
    assert r.status_code == 201, r.text
    inv = r.json()
    assert inv["balance"] == 15.06
    assert c.post("/api/payments",json={"invoice_id":inv["id"],"amount":15.06,"method":"upi"}).status_code == 201
    assert c.post("/api/payments",json={"invoice_id":inv["id"],"amount":1,"method":"cash"}).status_code == 422
    item = inv["items"][0]["id"]
    ret = {"lines":[{"invoice_item_id":item,"quantity":1}],"method":"cash"}
    assert c.post("/api/invoices/"+inv["id"]+"/returns",json=ret).status_code == 201
    assert c.post("/api/invoices/"+inv["id"]+"/returns",json=ret).status_code == 201
    assert c.post("/api/invoices/"+inv["id"]+"/returns",json=ret).status_code == 422
    detail = c.get("/api/invoices/"+inv["id"]).json()
    assert detail["balance"] == 0
    assert sum(p["amount"] for p in detail["payments"] if p["kind"] == "refund") == pytest.approx(20.06)
    assert c.get("/api/products").json()[0]["stock"] == 5

def test_tenant_isolation(client):
    c, _ = client
    register(c)
    pid = product(c)
    inv = bill(c,pid).json()
    c.post("/api/logout")
    register(c,"other@example.com")
    assert c.get("/api/products").json() == []
    assert c.get("/api/invoices/"+inv["id"]).status_code == 404
    assert bill(c,pid,key="request-other").status_code == 404
    assert c.post("/api/inventory",json={"product_id":pid,"quantity":2,"reason":"count"}).status_code == 404

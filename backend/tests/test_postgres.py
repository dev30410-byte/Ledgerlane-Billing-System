"""Optional integration test. TEST_DATABASE_URL must point to a disposable PostgreSQL database."""
import os
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4
import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from app.models import Base, Business, Branch, User, Product
from app.billing import create_bill
from app.schemas import Bill, Line

@pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="PostgreSQL test database not configured")
def test_simultaneous_sales_cannot_oversell():
    engine = create_engine(os.environ["TEST_DATABASE_URL"], pool_size=4)
    schema = "test_" + uuid4().hex
    with engine.begin() as conn:
        conn.execute(text('CREATE SCHEMA "' + schema + '"'))
    scoped = engine.execution_options(schema_translate_map={None: schema})
    try:
        Base.metadata.create_all(scoped)
        factory = sessionmaker(bind=scoped, expire_on_commit=False)
        with factory.begin() as db:
            b = Business(name="Test")
            db.add(b)
            db.flush()
            db.add(Branch(business_id=b.id, name="Main"))
            u = User(business_id=b.id, name="Cashier", email="test@example.com", password_hash="test", role="cashier")
            p = Product(business_id=b.id, name="One", sku="ONE", stock=1, purchase_price=1, selling_price=2, tax_rate=0)
            db.add_all([u,p])
            db.flush()
            user_id, product_id = u.id, p.id
        barrier = Barrier(2)
        def sell():
            with factory() as db:
                u = db.get(User,user_id)
                barrier.wait(timeout=10)
                try:
                    create_bill(db,u,Bill(lines=[Line(product_id=product_id,quantity=1)],request_key=str(uuid4())))
                    db.commit()
                    return 201
                except HTTPException as e:
                    db.rollback()
                    return e.status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: sell(), range(2)))
        assert sorted(results) == [201,409]
        with factory() as db:
            assert db.get(Product,product_id).stock == 0
    finally:
        with engine.begin() as conn:
            conn.execute(text('DROP SCHEMA "' + schema + '" CASCADE'))
        engine.dispose()

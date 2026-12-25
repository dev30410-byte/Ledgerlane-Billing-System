from datetime import timedelta
from sqlalchemy import select, func
from .models import Business, Product, Invoice
from .reports import bounds, revenue, report

def dashboard(db, bid):
    b = db.get(Business, bid)
    start, end = bounds(b, 1)
    month_start = start.astimezone(__import__("zoneinfo").ZoneInfo(b.timezone)).replace(day=1).astimezone(start.tzinfo)
    today = revenue(db, bid, start, end)
    previous = revenue(db, bid, start - timedelta(days=1), start)
    total_invoices = db.scalar(select(func.count()).select_from(Invoice).where(Invoice.business_id == bid))
    total_products = db.scalar(select(func.count()).select_from(Product).where(Product.business_id == bid))
    low = db.scalars(select(Product).where(Product.business_id == bid, Product.stock <= Product.low_stock).order_by(Product.stock)).all()
    trend = report(db, b, 14)
    return {"today": today, "yesterday": previous, "month": revenue(db, bid, month_start, end),
            "invoice_count": total_invoices, "product_count": total_products,
            "low_stock_count": len(low), "low_stock": [{"id": p.id, "name": p.name, "sku": p.sku, "stock": p.stock} for p in low[:5]],
            "series": trend["series"], "top_products": trend["top_products"][:5]}

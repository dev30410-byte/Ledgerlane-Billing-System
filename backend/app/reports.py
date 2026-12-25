from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from decimal import Decimal
from sqlalchemy import select, func
from .models import Invoice, InvoiceItem, Product, Payment, Return

def bounds(business, days):
    zone = ZoneInfo(business.timezone)
    today = datetime.now(zone).date()
    start = datetime.combine(today - timedelta(days=days-1), datetime.min.time(), zone)
    end = datetime.combine(today + timedelta(days=1), datetime.min.time(), zone)
    return start.astimezone(timezone.utc), end.astimezone(timezone.utc)

def revenue(db, bid, start, end):
    return db.scalar(select(func.coalesce(func.sum(Invoice.total), 0)).where(
        Invoice.business_id == bid, Invoice.created_at >= start, Invoice.created_at < end))

def report(db, b, days, product_limit=10):
    start, end = bounds(b, days)
    bid = b.id
    rows = db.execute(select(Invoice.created_at, Invoice.total).where(
        Invoice.business_id == bid, Invoice.created_at >= start, Invoice.created_at < end)).all()
    zone = ZoneInfo(b.timezone)
    series = {}
    first = start.astimezone(zone).date()
    for n in range(days):
        series[str(first + timedelta(days=n))] = Decimal(0)
    for stamp, total in rows:
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        key = str(stamp.astimezone(zone).date())
        if key in series:
            series[key] += total
    top = db.execute(select(InvoiceItem.product_name, func.sum(InvoiceItem.quantity), func.sum(InvoiceItem.net + InvoiceItem.tax))
        .join(Invoice, Invoice.id == InvoiceItem.invoice_id)
        .where(InvoiceItem.business_id == bid, Invoice.business_id == bid, Invoice.created_at >= start, Invoice.created_at < end)
        .group_by(InvoiceItem.product_name).order_by(func.sum(InvoiceItem.quantity).desc()).limit(product_limit)).all()
    pay = db.execute(select(Payment.method, Payment.kind, func.sum(Payment.amount)).where(
        Payment.business_id == bid, Payment.created_at >= start, Payment.created_at < end).group_by(Payment.method, Payment.kind)).all()
    returns = db.scalar(select(func.coalesce(func.sum(Return.total), 0)).where(
        Return.business_id == bid, Return.created_at >= start, Return.created_at < end))
    return {"revenue": sum(series.values()), "invoice_count": len(rows), "returns": returns,
            "series": [{"date": k, "sales": v} for k, v in series.items()],
            "top_products": [{"name": n, "quantity": q, "sales": s} for n,q,s in top],
            "payments": [{"method": m, "kind": k, "amount": a} for m,k,a in pay]}

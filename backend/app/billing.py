from collections import Counter
from decimal import Decimal, ROUND_HALF_UP
import hashlib
from fastapi import HTTPException
from sqlalchemy import select, func
from .models import Business, Branch, Customer, Product, Invoice, InvoiceItem, Payment, Movement, Return, ReturnItem
from .schemas import Bill, ReturnIn, PaymentIn

ZERO = Decimal("0.00")

def money(value):
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

def calculate(lines, discount):
    # Each input is (quantity, unit price, tax rate). Allocate discount by cumulative proportion.
    gross = sum((money(q * p) for q, p, _ in lines), ZERO)
    if discount > gross:
        raise HTTPException(422, "Discount exceeds subtotal")
    result = []
    allocated = ZERO
    running = ZERO
    for q, p, rate in lines:
        base = money(q * p)
        running += base
        cumulative = money(discount * running / gross) if gross else ZERO
        net = base - (cumulative - allocated)
        allocated = cumulative
        tax = money(net * rate / 100)
        result.append((net, tax))
    tax = sum((x[1] for x in result), ZERO)
    total = money(gross - discount + tax)
    if gross > Decimal("999999999999.99") or total > Decimal("999999999999.99"):
        raise HTTPException(422, "Invoice amount exceeds the supported limit")
    return gross, tax, total, result

def owned(db, model, ident, bid, lock=False):
    query = select(model).where(model.id == ident, model.business_id == bid)
    if lock:
        query = query.with_for_update()
    obj = db.scalar(query)
    if obj is None:
        raise HTTPException(404, "Record not found")
    return obj

def balance(db, invoice):
    paid = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0)).where(
        Payment.business_id == invoice.business_id, Payment.invoice_id == invoice.id,
        Payment.kind == "payment")) or ZERO
    refunded = db.scalar(select(func.coalesce(func.sum(Payment.amount), 0)).where(
        Payment.business_id == invoice.business_id, Payment.invoice_id == invoice.id,
        Payment.kind == "refund")) or ZERO
    returned = db.scalar(select(func.coalesce(func.sum(Return.total), 0)).where(
        Return.business_id == invoice.business_id, Return.invoice_id == invoice.id)) or ZERO
    return max(ZERO, money(invoice.total - returned - paid + refunded))

def create_bill(db, user, data: Bill):
    bid = user.business_id
    # Serialize invoice numbering and idempotency checks per business.
    business = db.scalar(select(Business).where(Business.id == bid).with_for_update())
    digest = hashlib.sha256(data.model_dump_json(exclude={"request_key"}).encode()).hexdigest()
    existing = db.scalar(select(Invoice).where(Invoice.business_id == bid, Invoice.request_key == data.request_key))
    if existing:
        if existing.request_hash != digest:
            raise HTTPException(409, "Request key already used for a different bill")
        return existing
    if data.customer_id:
        owned(db, Customer, data.customer_id, bid)
    branch = db.scalar(select(Branch).where(Branch.business_id == bid).order_by(Branch.id))
    if not branch:
        raise HTTPException(409, "Business has no branch")
    counts = Counter()
    for line in data.lines:
        counts[line.product_id] += line.quantity
    products = [owned(db, Product, key, bid, True) for key in sorted(counts)]
    for p in products:
        if p.stock < counts[p.id]:
            raise HTTPException(409, "Insufficient stock for " + p.name)
    subtotal, tax, total, amounts = calculate(
        [(counts[p.id], p.selling_price, p.tax_rate) for p in products], data.discount)
    paid = total if data.paid is None else data.paid
    if paid > total:
        raise HTTPException(422, "Payment exceeds invoice total")
    inv = Invoice(business_id=bid, branch_id=branch.id, user_id=user.id,
                  customer_id=data.customer_id, number=f"{business.invoice_prefix}-{business.next_invoice:06d}",
                  request_key=data.request_key, request_hash=digest, subtotal=subtotal,
                  discount=data.discount, tax=tax, total=total)
    business.next_invoice += 1
    db.add(inv)
    db.flush()
    for p, (net, line_tax) in zip(products, amounts):
        qty = counts[p.id]
        p.stock -= qty
        db.add(InvoiceItem(business_id=bid, invoice_id=inv.id, product_id=p.id,
                           product_name=p.name, quantity=qty, unit_price=p.selling_price,
                           tax_rate=p.tax_rate, net=net, tax=line_tax))
        db.add(Movement(business_id=bid, product_id=p.id, quantity=-qty, reason="sale", reference_id=inv.id))
    if paid:
        db.add(Payment(business_id=bid, invoice_id=inv.id, method=data.payment_method, amount=paid))
    db.flush()
    return inv

def add_payment(db, bid, data: PaymentIn):
    inv = owned(db, Invoice, data.invoice_id, bid, True)
    if data.amount > balance(db, inv):
        raise HTTPException(422, "Payment exceeds outstanding balance")
    p = Payment(business_id=bid, invoice_id=inv.id, method=data.method, amount=data.amount)
    db.add(p)
    db.flush()
    return p

def process_return(db, bid, invoice_id, data: ReturnIn):
    inv = owned(db, Invoice, invoice_id, bid, True)
    counts = Counter()
    for line in data.lines:
        counts[line.invoice_item_id] += line.quantity
    ret = Return(business_id=bid, invoice_id=inv.id, total=ZERO)
    db.add(ret)
    db.flush()
    total = ZERO
    for item_id in sorted(counts):
        item = owned(db, InvoiceItem, item_id, bid)
        if item.invoice_id != inv.id:
            raise HTTPException(422, "Item does not belong to invoice")
        prev_qty, prev_amount = db.execute(select(func.coalesce(func.sum(ReturnItem.quantity), 0),
            func.coalesce(func.sum(ReturnItem.amount), 0)).where(
            ReturnItem.business_id == bid, ReturnItem.invoice_item_id == item.id)).one()
        qty = counts[item_id]
        if prev_qty + qty > item.quantity:
            raise HTTPException(422, "Return exceeds sold quantity")
        amount = money((item.net + item.tax) * (prev_qty + qty) / item.quantity - prev_amount)
        p = owned(db, Product, item.product_id, bid, True)
        p.stock += qty
        db.add(ReturnItem(business_id=bid, return_id=ret.id, invoice_item_id=item.id, quantity=qty, amount=amount))
        db.add(Movement(business_id=bid, product_id=p.id, quantity=qty, reason="return", reference_id=ret.id))
        total += amount
    # Reduce unpaid balance first. Only the excess is refunded.
    db.flush()
    outstanding = balance(db, inv)
    ret.total = total
    refund = max(ZERO, total - outstanding)
    if refund:
        db.add(Payment(business_id=bid, invoice_id=inv.id, method=data.method, amount=refund, kind="refund"))
    db.flush()
    return ret

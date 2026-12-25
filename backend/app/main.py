import os
import smtplib
from email.message import EmailMessage
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from io import BytesIO, StringIO
import csv
from fastapi import FastAPI, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from pwdlib import PasswordHash
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from reportlab.pdfgen import canvas
from .db import db_session
from .models import Business, Branch, User, Customer, Category, Product, Invoice, InvoiceItem, Payment, Movement, Return, ReturnItem, now
from .schemas import Register, Login, ProductIn, CustomerIn, CategoryIn, Bill, PaymentIn, ReturnIn, Adjustment, SettingsIn, UserIn, UserUpdate, Recovery, Reset
from .billing import owned, create_bill, add_payment, process_return, balance

app = FastAPI(title="Ledgerlane API", version="1.0.0")
passwords = PasswordHash.recommended()
secret = os.getenv("APP_SECRET")
if os.getenv("APP_ENV") == "production" and (not secret or len(secret) < 32 or secret == "local-development-only-change-before-deployment"):
    raise RuntimeError("Set a unique APP_SECRET of at least 32 characters for production")
if not secret:
    if os.getenv("APP_ENV") == "production":
        raise RuntimeError("APP_SECRET is required")
    secret = "local-development-only-change-before-deployment"
tokens = URLSafeTimedSerializer(secret)

def view(obj):
    return {c.key: getattr(obj, c.key) for c in obj.__table__.columns
            if c.key not in {"password_hash", "request_hash", "request_key"}}

@app.exception_handler(IntegrityError)
async def integrity_error(request, exc):
    return JSONResponse(status_code=409, content={"detail": "A record with these details already exists"})

def session_cookie(response, user):
    token = tokens.dumps({"id": user.id, "version": user.password_hash[-16:]}, salt="session")
    response.set_cookie("ledger_session", token, httponly=True, secure=os.getenv("APP_ENV") == "production",
                        samesite="lax", max_age=43200, path="/")

def current(request: Request, db: Session = Depends(db_session)):
    token = request.cookies.get("ledger_session", "")
    try:
        data = tokens.loads(token, salt="session", max_age=43200)
        user = db.get(User, data["id"])
        if not user or not user.active or user.password_hash[-16:] != data["version"]:
            raise BadSignature("Invalid session")
        return user
    except (BadSignature, KeyError, TypeError):
        raise HTTPException(401, "Please sign in")

def manager(user=Depends(current)):
    if user.role not in {"owner", "admin"}:
        raise HTTPException(403, "Administrator access required")
    return user

def owner(user=Depends(current)):
    if user.role != "owner":
        raise HTTPException(403, "Owner access required")
    return user

@app.get("/api/health")
def health(db: Session = Depends(db_session)):
    db.execute(select(1))
    return {"status": "ok"}

@app.post("/api/register", status_code=201)
def register(data: Register, response: Response, db: Session = Depends(db_session)):
    email = data.email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "Email already registered")
    b = Business(name=data.business)
    db.add(b)
    db.flush()
    db.add(Branch(business_id=b.id, name="Main branch"))
    u = User(business_id=b.id, name=data.name, email=email, password_hash=passwords.hash(data.password), role="owner")
    db.add(u)
    db.commit()
    session_cookie(response, u)
    return {"user": view(u), "business": view(b)}

@app.post("/api/login")
def login(data: Login, response: Response, db: Session = Depends(db_session)):
    u = db.scalar(select(User).where(User.email == data.email.strip().lower()))
    if not u or not u.active or not passwords.verify(data.password, u.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    session_cookie(response, u)
    return {"user": view(u), "business": view(db.get(Business, u.business_id))}

@app.post("/api/logout")
def logout(response: Response):
    response.delete_cookie("ledger_session", path="/")
    return {"ok": True}

@app.get("/api/me")
def me(user=Depends(current), db: Session = Depends(db_session)):
    return {"user": view(user), "business": view(db.get(Business, user.business_id))}

@app.post("/api/recovery")
def recovery(data: Recovery, db: Session = Depends(db_session)):
    host = os.getenv("SMTP_HOST")
    if not host:
        raise HTTPException(503, "Account recovery email is not configured. Contact your administrator.")
    u = db.scalar(select(User).where(User.email == data.email.strip().lower(), User.active == True))
    if u:
        token = tokens.dumps({"id": u.id, "version": u.password_hash[-16:]}, salt="recovery")
        msg = EmailMessage()
        msg["Subject"] = "Reset your Ledgerlane password"
        msg["From"] = os.environ["SMTP_FROM"]
        msg["To"] = u.email
        msg.set_content("Reset your password: " + os.environ["PUBLIC_URL"].rstrip("/") + "/?reset=" + token)
        try:
            with smtplib.SMTP(host, int(os.getenv("SMTP_PORT", "587")), timeout=15) as smtp:
                smtp.starttls()
                if os.getenv("SMTP_USER"):
                    smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
                smtp.send_message(msg)
        except (OSError, smtplib.SMTPException):
            raise HTTPException(503, "Recovery email could not be sent")
    return {"ok": True}

@app.post("/api/reset")
def reset(data: Reset, db: Session = Depends(db_session)):
    try:
        payload = tokens.loads(data.token, salt="recovery", max_age=1800)
        u = db.get(User, payload["id"])
        if not u or not u.active or u.password_hash[-16:] != payload["version"]:
            raise BadSignature("Invalid")
    except (BadSignature, KeyError):
        raise HTTPException(400, "Reset link is invalid or expired")
    u.password_hash = passwords.hash(data.password)
    db.commit()
    return {"ok": True}

@app.get("/api/products")
def products(q: str = "", user=Depends(current), db: Session = Depends(db_session)):
    stmt = select(Product).where(Product.business_id == user.business_id)
    if q:
        pattern = "%" + q + "%"
        from sqlalchemy import or_
        stmt = stmt.where(or_(Product.name.ilike(pattern), Product.sku.ilike(pattern), Product.barcode.ilike(pattern)))
    return [view(p) for p in db.scalars(stmt.order_by(Product.name))]

def check_category(db, data, bid):
    if data.category_id:
        owned(db, Category, data.category_id, bid)

@app.post("/api/products", status_code=201)
def product_create(data: ProductIn, user=Depends(manager), db: Session = Depends(db_session)):
    check_category(db, data, user.business_id)
    p = Product(business_id=user.business_id, **data.model_dump(exclude={"stock"}), stock=data.stock)
    db.add(p)
    db.flush()
    if p.stock:
        db.add(Movement(business_id=user.business_id, product_id=p.id, quantity=p.stock, reason="opening"))
    db.commit()
    return view(p)

@app.put("/api/products/{ident}")
def product_edit(ident: str, data: ProductIn, user=Depends(manager), db: Session = Depends(db_session)):
    p = owned(db, Product, ident, user.business_id, True)
    check_category(db, data, user.business_id)
    for key, value in data.model_dump(exclude={"stock"}).items():
        setattr(p, key, value)
    db.commit()
    return view(p)

@app.get("/api/categories")
def categories(user=Depends(current), db: Session = Depends(db_session)):
    return [view(c) for c in db.scalars(select(Category).where(Category.business_id == user.business_id).order_by(Category.name))]

@app.post("/api/categories", status_code=201)
def category_create(data: CategoryIn, user=Depends(manager), db: Session = Depends(db_session)):
    c = Category(business_id=user.business_id, **data.model_dump())
    db.add(c)
    db.commit()
    return view(c)

@app.get("/api/customers")
def customers(user=Depends(current), db: Session = Depends(db_session)):
    result = []
    for c in db.scalars(select(Customer).where(Customer.business_id == user.business_id).order_by(Customer.name)):
        invoices = db.scalars(select(Invoice).where(Invoice.business_id == user.business_id, Invoice.customer_id == c.id)).all()
        result.append({**view(c), "outstanding": sum((balance(db, i) for i in invoices), Decimal(0))})
    return result

@app.post("/api/customers", status_code=201)
def customer_create(data: CustomerIn, user=Depends(current), db: Session = Depends(db_session)):
    c = Customer(business_id=user.business_id, **data.model_dump())
    db.add(c)
    db.commit()
    return view(c)

@app.put("/api/customers/{ident}")
def customer_edit(ident: str, data: CustomerIn, user=Depends(current), db: Session = Depends(db_session)):
    c = owned(db, Customer, ident, user.business_id)
    for key, value in data.model_dump().items():
        setattr(c, key, value)
    db.commit()
    return view(c)

@app.get("/api/inventory")
def inventory(user=Depends(current), db: Session = Depends(db_session)):
    return [view(m) for m in db.scalars(select(Movement).where(Movement.business_id == user.business_id).order_by(Movement.created_at.desc()).limit(500))]

@app.post("/api/inventory", status_code=201)
def adjust(data: Adjustment, user=Depends(manager), db: Session = Depends(db_session)):
    p = owned(db, Product, data.product_id, user.business_id, True)
    if not data.quantity or p.stock + data.quantity < 0:
        raise HTTPException(422, "Adjustment must be nonzero and cannot make stock negative")
    p.stock += data.quantity
    m = Movement(business_id=user.business_id, product_id=p.id, quantity=data.quantity, reason=data.reason)
    db.add(m)
    db.commit()
    return view(m)

def invoice_view(db, inv, detail=False):
    result = view(inv)
    result["balance"] = balance(db, inv)
    result["customer_name"] = db.get(Customer, inv.customer_id).name if inv.customer_id else "Walk-in customer"
    if detail:
        items = db.scalars(select(InvoiceItem).where(InvoiceItem.business_id == inv.business_id, InvoiceItem.invoice_id == inv.id)).all()
        result["items"] = []
        for item in items:
            returned = db.scalar(select(func.coalesce(func.sum(ReturnItem.quantity), 0)).where(
                ReturnItem.business_id == inv.business_id, ReturnItem.invoice_item_id == item.id))
            result["items"].append({**view(item), "returned": returned})
        result["payments"] = [view(p) for p in db.scalars(select(Payment).where(Payment.business_id == inv.business_id, Payment.invoice_id == inv.id))]
    return result

@app.post("/api/invoices", status_code=201)
def invoice_create(data: Bill, user=Depends(current), db: Session = Depends(db_session)):
    inv = create_bill(db, user, data)
    db.commit()
    return invoice_view(db, inv, True)

@app.get("/api/invoices")
def invoices(q: str = "", status: str = "all", offset: int = 0, limit: int = 1000,
             user=Depends(current), db: Session = Depends(db_session)):
    if offset < 0 or limit < 1 or limit > 1000 or status not in ("all", "due", "paid"):
        raise HTTPException(422, "Invalid invoice filter")
    stmt = select(Invoice).where(Invoice.business_id == user.business_id)
    if q:
        from sqlalchemy import or_
        stmt = stmt.outerjoin(Customer, (Customer.id == Invoice.customer_id) & (Customer.business_id == user.business_id))
        stmt = stmt.where(or_(Invoice.number.ilike("%" + q + "%"), Customer.name.ilike("%" + q + "%")))
    if status != "all":
        paid = select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.invoice_id == Invoice.id, Payment.business_id == user.business_id, Payment.kind == "payment").correlate(Invoice).scalar_subquery()
        refunded = select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.invoice_id == Invoice.id, Payment.business_id == user.business_id, Payment.kind == "refund").correlate(Invoice).scalar_subquery()
        returned = select(func.coalesce(func.sum(Return.total), 0)).where(Return.invoice_id == Invoice.id, Return.business_id == user.business_id).correlate(Invoice).scalar_subquery()
        due = Invoice.total - returned - paid + refunded
        stmt = stmt.where(due > 0 if status == "due" else due <= 0)
    return [invoice_view(db, i) for i in db.scalars(stmt.order_by(Invoice.created_at.desc(), Invoice.id.desc()).offset(offset).limit(limit))]

@app.get("/api/customers/{ident}/invoices")
def customer_invoices(ident: str, offset: int = 0, limit: int = 100, user=Depends(current), db: Session = Depends(db_session)):
    owned(db, Customer, ident, user.business_id)
    if offset < 0 or not 1 <= limit <= 1000:
        raise HTTPException(422, "Invalid pagination")
    return [invoice_view(db, i) for i in db.scalars(select(Invoice).where(
        Invoice.business_id == user.business_id, Invoice.customer_id == ident)
        .order_by(Invoice.created_at.desc()).offset(offset).limit(limit))]

@app.get("/api/invoices/{ident}")
def invoice_detail(ident: str, user=Depends(current), db: Session = Depends(db_session)):
    return invoice_view(db, owned(db, Invoice, ident, user.business_id), True)

@app.post("/api/invoices/{ident}/returns", status_code=201)
def invoice_return(ident: str, data: ReturnIn, user=Depends(manager), db: Session = Depends(db_session)):
    ret = process_return(db, user.business_id, ident, data)
    db.commit()
    return view(ret)

@app.get("/api/invoices/{ident}/pdf")
def invoice_pdf(ident: str, user=Depends(current), db: Session = Depends(db_session)):
    inv = owned(db, Invoice, ident, user.business_id)
    b = db.get(Business, user.business_id)
    detail = invoice_view(db, inv, True)
    buf = BytesIO()
    pdf = canvas.Canvas(buf)
    y = 790
    def line(text, size=11):
        nonlocal y
        if y < 55:
            pdf.showPage()
            y = 790
        pdf.setFont("Helvetica", size)
        pdf.drawString(45, y, str(text)[:110])
        y -= size + 9
    line(b.name, 22)
    line(b.address)
    line("Invoice " + inv.number, 16)
    line(str(inv.created_at) + " | " + detail["customer_name"])
    y -= 12
    for item in detail["items"]:
        line(f'{item["product_name"]}  |  {item["quantity"]} x {item["unit_price"]}  |  Tax {item["tax_rate"]}%  |  {item["net"] + item["tax"]}')
    y -= 12
    for label, value in [("Subtotal", inv.subtotal), ("Discount", inv.discount), ("Tax", inv.tax), ("Total", inv.total), ("Outstanding", detail["balance"])]:
        line(f"{label}: {b.currency} {value}", 13 if label == "Total" else 11)
    pdf.save()
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="{inv.number}.pdf"'})

@app.get("/api/payments")
def payments(user=Depends(current), db: Session = Depends(db_session)):
    rows = db.execute(select(Payment, Invoice.number).join(Invoice, Payment.invoice_id == Invoice.id)
        .where(Payment.business_id == user.business_id, Invoice.business_id == user.business_id).order_by(Payment.created_at.desc()).limit(1000))
    return [{**view(p), "invoice_number": number} for p, number in rows]

@app.post("/api/payments", status_code=201)
def payment_create(data: PaymentIn, user=Depends(current), db: Session = Depends(db_session)):
    p = add_payment(db, user.business_id, data)
    db.commit()
    return view(p)

@app.get("/api/settings")
def settings(user=Depends(current), db: Session = Depends(db_session)):
    return view(db.get(Business, user.business_id))

@app.put("/api/settings")
def settings_edit(data: SettingsIn, user=Depends(owner), db: Session = Depends(db_session)):
    try:
        ZoneInfo(data.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        raise HTTPException(422, "Unknown time zone")
    b = db.get(Business, user.business_id)
    for key, value in data.model_dump().items():
        setattr(b, key, value)
    db.commit()
    return view(b)

@app.get("/api/users")
def users(user=Depends(manager), db: Session = Depends(db_session)):
    return [view(u) for u in db.scalars(select(User).where(User.business_id == user.business_id).order_by(User.name))]

@app.post("/api/users", status_code=201)
def user_create(data: UserIn, user=Depends(manager), db: Session = Depends(db_session)):
    if user.role != "owner" and data.role != "cashier":
        raise HTTPException(403, "Only the owner can appoint administrators")
    u = User(business_id=user.business_id, name=data.name, email=data.email.strip().lower(),
             password_hash=passwords.hash(data.password), role=data.role)
    db.add(u)
    db.commit()
    return view(u)

@app.put("/api/users/{ident}")
def user_edit(ident: str, data: UserUpdate, user=Depends(manager), db: Session = Depends(db_session)):
    u = owned(db, User, ident, user.business_id)
    if u.role == "owner" or u.id == user.id or (user.role != "owner" and (u.role != "cashier" or data.role != "cashier")):
        raise HTTPException(403, "This account cannot be changed")
    u.role, u.active = data.role, data.active
    db.commit()
    return view(u)

@app.get("/api/dashboard")
def dashboard_api(user=Depends(current), db: Session = Depends(db_session)):
    from .dashboard import dashboard
    return dashboard(db, user.business_id)

@app.get("/api/reports")
def reports(days: int = 7, user=Depends(current), db: Session = Depends(db_session)):
    from .reports import report
    if days not in (1, 7, 30):
        raise HTTPException(422, "Choose 1, 7 or 30 days")
    return report(db, db.get(Business, user.business_id), days)

@app.get("/api/reports/export")
def export_report(kind: str = "sales", days: int = 7, user=Depends(current), db: Session = Depends(db_session)):
    from .reports import report
    if days not in (1, 7, 30):
        raise HTTPException(422, "Choose 1, 7 or 30 days")
    data = report(db, db.get(Business, user.business_id), days, product_limit=None)
    if kind == "sales":
        rows, fields = data["series"], ["date", "sales"]
    elif kind == "products":
        rows, fields = data["top_products"], ["name", "quantity", "sales"]
    elif kind == "payments":
        rows, fields = data["payments"], ["method", "kind", "amount"]
    elif kind == "inventory":
        rows = [view(p) for p in db.scalars(select(Product).where(Product.business_id == user.business_id))]
        fields = ["name", "sku", "stock", "low_stock", "purchase_price", "selling_price"]
    else:
        raise HTTPException(422, "Unknown report")
    stream = StringIO()
    writer = csv.DictWriter(stream, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        # Escape values interpreted as formulas by spreadsheet applications.
        writer.writerow({k: ("'" + v if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", chr(9), chr(13)) else v) for k, v in row.items()})
    return StreamingResponse(iter([stream.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="{kind}-report.csv"'})

from test_billing import client, register, product, bill

def test_history_reports_and_downloads(client):
    c, _ = client
    register(c)
    pid = product(c)
    inv = bill(c,pid,paid=0).json()
    assert len(c.get("/api/invoices?status=due&limit=1").json()) == 1
    assert c.get("/api/invoices?status=paid").json() == []
    assert c.get("/api/invoices?q=" + inv["number"]).json()[0]["id"] == inv["id"]
    assert c.get("/api/dashboard").json()["invoice_count"] == 1
    assert c.get("/api/reports?days=7").json()["invoice_count"] == 1
    pdf = c.get("/api/invoices/" + inv["id"] + "/pdf")
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF")
    csv = c.get("/api/reports/export?kind=inventory")
    assert csv.status_code == 200
    assert "Coffee" in csv.text

def test_cashier_permissions(client):
    c, _ = client
    register(c)
    r = c.post("/api/users",json={"name":"Cashier","email":"cashier@example.com","password":"cashier-password-123","role":"cashier"})
    assert r.status_code == 201, r.text
    c.post("/api/logout")
    assert c.post("/api/login",json={"email":"cashier@example.com","password":"cashier-password-123"}).status_code == 200
    assert c.get("/api/users").status_code == 403
    assert c.post("/api/categories",json={"name":"Food"}).status_code == 403
    assert c.get("/api/products").status_code == 200

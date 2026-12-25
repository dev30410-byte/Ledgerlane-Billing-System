# Ledgerlane

A responsive billing and inventory workspace for retailers. The application uses React, TypeScript, Tailwind CSS, Recharts and Lucide on the frontend, and FastAPI, SQLAlchemy, Alembic and PostgreSQL on the backend.

## Publish online

Follow the [Render preview guide](docs/render-preview.md) to publish a temporary online preview. Free databases expire, so use paid resources and backups for real business records.

## Quick start with Docker

Install Docker with Compose, then run these commands from the project directory.

```sh
cp .env.example .env
docker compose up --build -d
```

Open http://localhost:8080. Register a new business to start with an empty workspace.

To explore with sample data in the development environment, run

```sh
docker compose exec api python -m app.seed
```

Sign in with `demo@ledgerlane.local` and `LedgerlaneDemo2026!`. The seed creates an independent business with products, customers and invoices. It is disabled when APP_ENV is production.

On Windows PowerShell, use `Copy-Item .env.example .env` for the copy step.

## Included workflows

- Business registration, sign-in, email-based account recovery and owner, admin and cashier roles
- Dashboard with sales trends, low-stock alerts, recent invoices and best sellers
- Product catalog, categories, image URLs, SKU and barcode lookup, pricing and tax settings
- Touch-friendly billing, discounts, tax, partial payments, invoice numbering, PDF download and printing
- Inventory movements, stock adjustments, returns and refunds
- Customer profiles, purchase history and outstanding balances
- Payment activity, sales and inventory reports, and CSV exports
- Business branding, currency and time zone settings
- Responsive layouts, light and dark themes, installable PWA and online status

## Local development

The recommended database is PostgreSQL 16. Start it with the development override, which exposes the database on the local machine only.

```sh
docker compose -f compose.yml -f compose.dev.yml up -d db
```

Install Python 3.12, Node.js 24 and pnpm 11.25.0. In a terminal from the project root, run

```sh
python -m venv .venv
# macOS or Linux
source .venv/bin/activate
# Windows PowerShell uses .venv\Scripts\Activate.ps1 instead
pip install -r backend/requirements.txt
cd backend
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

The default database URL is `postgresql+psycopg://billing:billing@localhost:5432/billing`. Set the `DATABASE_URL` environment variable before running migrations and the API if your database differs.

In a second terminal

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:5173. The development server proxies API requests to port 8000. For a frontend production build, run `pnpm build` in the frontend directory.

## Tests

From the backend directory, with the virtual environment active, run

```sh
python -m pytest -q
```

The default tests use an in-memory database for API and calculation checks. The PostgreSQL concurrency test is skipped unless `TEST_DATABASE_URL` is set. Point it at a disposable PostgreSQL database where the test can create and remove its own uniquely named schema.

```sh
TEST_DATABASE_URL=postgresql+psycopg://billing:billing@localhost:5432/billing python -m pytest -q
```

In PowerShell, set `$env:TEST_DATABASE_URL` before running pytest.

## Billing behavior

Prices and tax rates are copied into invoice items at sale time. Discounts are allocated proportionally across lines before tax, with decimal half-up rounding. The server calculates all final amounts. Sales lock the business numbering record and product rows in one transaction. A repeated invoice request key returns the original invoice when its contents match.

Returns restore stock and reduce outstanding balances first. Any remaining return value is recorded as a refund. Payment methods record transactions performed by the shop. The application does not process card or UPI transfers through a payment gateway.

The PWA caches the application shell. Creating invoices requires an online connection. Offline invoice synchronization is intentionally outside the current scope.

## Deployment

See [Deployment guide](docs/deployment.md) for HTTPS hosting, configuration, email recovery, backups and restoration.

## Project layout

- `backend/app` contains the API, data models, billing logic and demonstration seed.
- `backend/migrations` contains Alembic database migrations.
- `backend/tests` contains workflow and PostgreSQL concurrency tests.
- `frontend/src` contains the responsive application.
- `frontend/public` contains PWA assets.
- `ops` contains the scheduled database backup script.

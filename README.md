# Saffron Lounge — Restaurant Management, POS & Ordering Platform

[![Django 5](https://img.shields.io/badge/Django-5.x-092E20?logo=django&logoColor=white)](backend/)
[![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](frontend/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](frontend/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](docker-compose.yml)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](docker-compose.yml)
[![Tests](https://img.shields.io/badge/Tests-115%20Passing-2EA44F)](#testing)

Full-stack restaurant operations platform combining a **customer food-ordering storefront**, **counter Point-of-Sale (POS)**, **live Kitchen Display System (KDS)**, and **admin operations console**—engineered with Django REST Framework, Redis caching, React + TypeScript, and Stripe/bKash payment gateways.

---

## Live Links

| Resource | URL |
| :--- | :--- |
| **Live Web App** | https://saffron-lounge-ui.onrender.com |
| **Swagger / OpenAPI Docs** | https://saffron-lounge-api.onrender.com/api/docs/ |
| **Postman Documentation** | https://documenter.getpostman.com/view/53341122/2sBYPy3XHE |

> Hosted on Render's free tier (first cold request may take ~30–50s). Runs with **Public Demo Mode (`DEMO_MODE=true`)** guardrails and automatic 6-hour state restoration so live visitors can test freely without breaking seeded catalog data.

---

## Key Features

### Customer Storefront
- **Hierarchical Menu & Variations:** DFS parent/sub-category navigation, dish sizes/portions, reusable add-ons, and real-time fixed-stock badges (`Only N left` / `Sold Out`).
- **Hybrid Discounts & Promo Coupons:** Dish-level percentage/flat offers with optional schedules, per-variation `sale_price` overrides (no double stacking), and live checkout coupon validation.
- **Multi-Currency & Tax Preview:** Base BDT (`৳`) pricing with live auto/manual FX conversion (`BDT ⇄ USD ⇄ EUR ⇄ GBP`), NBR VAT (Mushak-6.3), Dine-In Service Charge, and Delivery Fee thresholds.
- **Payments & Reviews:** Hosted **Stripe Checkout** (signed webhook), **bKash Tokenized Checkout** (55-min Redis token cache), sandbox Cash/Card/MFS modes with copyable test credentials, and verified customer dish reviews.

### Counter POS, KDS & Admin Console
- **Counter POS (`/admin/pos`):** Split-pane register with add-ons, variations, discounts, quick-tender change calculator, and **80mm thermal receipt & Kitchen Order Ticket (KOT)** printing.
- **Kitchen Display System (`/admin/kds`):** Real-time 3-column FIFO prep board (`Queued → Preparing → Ready`) with live elapsed timers, overdue alerts, and Web Audio bell chime.
- **Operations & Settings (`/admin/*`):** Dynamic branding, currency/FX, VAT/BIN & fee settings, catalog/stock/coupon/review moderation, user management with admin password reset, analytics charts, and CSV exports.

### Backend Engineering
- **Performance & Consistency:** Generation-versioned Redis caching with signal auto-invalidation, atomic `select_for_update()` stock/coupon locking, and `Idempotency-Key` replay protection.
- **Security & Guardrails:** JWT RBAC (`ADMIN`, `STAFF`, `CUSTOMER`) with token blacklisting, scoped DRF rate throttling, production security headers, and `DEMO_MODE` protection for core demo accounts and catalog records.

---

## Architecture

```mermaid
flowchart LR
    UI["React 18 + TypeScript SPA (Storefront, POS, KDS, Admin)"]
    API["Django 5 + DRF API (JWT RBAC, Throttling, Idempotency)"]
    PG[("PostgreSQL 16 (Row Locks & Order Snapshots)")]
    Redis[("Redis 7 (Catalog/KPI Cache & bKash Token)")]
    GW["Stripe & bKash (Hosted Gateways & Webhooks)"]

    UI --> API
    API --> PG
    API --> Redis
    API --> GW
```

---

## Quick Start

### Docker Compose (Recommended)

```bash
git clone https://github.com/ArkaKarmoker/restaurant-management-system.git
cd restaurant-management-system
docker compose up --build
```

- **Frontend:** http://localhost:5173
- **API & Swagger Docs:** http://localhost:8000/api/ · http://localhost:8000/api/docs/
- **Health Probe (DB + Redis):** http://localhost:8000/api/health/

<details>
<summary><strong>Manual Local Setup (without Docker)</strong></summary>

**Backend (Python 3.12+ — falls back cleanly to LocMemCache if Redis is omitted):**
```bash
cd backend
python -m venv .venv
# Windows: .\.venv\Scripts\Activate.ps1 | macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_demo_data
python manage.py runserver 8000
```

**Frontend (Node.js 18+):**
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

</details>

---

## Demo Accounts & Promo Codes

Seeded automatically via `python manage.py seed_demo_data` (also available via 1-click quick-fill on `/login`):

| Role | Username | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin@saffronlounge.local` | `Admin@1234` |
| **Staff** | `staff` | `staff@saffronlounge.local` | `Staff@1234` |
| **Customer** | `customer` | `customer@saffronlounge.local` | `Customer@1234` |

- **Promo Codes (BDT `৳`):** `WELCOME10` (10% off ≥ ৳600), `FEAST15` (15% off ≥ ৳1,500), `SAVE150` (৳150 off ≥ ৳900), `BASHUNDHARA20` (20% off ≥ ৳1,200), `WEEKEND12` (12% off ≥ ৳800).
- **Sandbox Payments:** Copyable Stripe test card & bKash sandbox wallet credentials are displayed directly in checkout.

---

## API & Project Structure

<details>
<summary><strong>Key API Endpoints</strong></summary>

| Group | Endpoints |
| :--- | :--- |
| **Health & Demo** | `GET /api/health/`, `GET /api/demo/status/`, `POST /api/demo/reset/` |
| **Auth & Users** | `POST /api/register/`, `/api/login/`, `/api/logout/`, `GET/PATCH /api/users/`, `POST /api/users/:id/set-password/` |
| **Catalog & Reviews** | `GET /api/categories/tree/`, `/api/foods/?on_sale=true`, `/api/food-addons/`, `/api/foods/:id/reviews/` |
| **Settings & Coupons** | `GET/PATCH /api/settings/`, `GET /api/settings/exchange-rates/`, `/api/coupons/`, `POST /api/coupons/validate/` |
| **Orders, POS & Payments** | `POST /api/orders/`, `POST /api/orders/pos/`, `POST /api/payments/initiate/`, `/api/payments/verify/`, webhooks |
| **Analytics** | `GET /api/dashboard/`, `GET /api/reports/sales/` |

</details>

```text
backend/                 Django 5 REST API, migrations, demo seed/reset commands & Pytest suite
frontend/                React 18 + TypeScript SPA (Storefront, POS, KDS, Admin) & Vitest suite
postman/                 Git-native Postman v3 collection, environments & OpenAPI 3.0.3 spec
.github/workflows/       Scheduled 6-hour Render demo auto-reset workflow
docker-compose.yml       PostgreSQL 16 + Redis 7 + Django Gunicorn API + Vite UI
render.yaml              Render Blueprint (PostgreSQL + Docker API + Static Site)
```

---

## Testing

```bash
# Backend (54 Pytest integration, concurrency, cache, discount & demo-mode tests)
cd backend && pytest

# Frontend (61 Vitest UI tests + TypeScript & Vite production build)
cd frontend && npm test && npm run build

# API Contract Validation (Postman CLI — 81 scanned, 0 warnings/errors)
postman collection lint "postman/collections/Saffron Lounge API"
```

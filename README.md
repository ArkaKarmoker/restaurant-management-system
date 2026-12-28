# Saffron Lounge — Restaurant Management System

Production-grade full-stack restaurant operations, counter **Point-of-Sale (POS)**, **Kitchen Display System (KDS)**, dining floor management, and online food ordering platform built with **Django REST Framework**, **Redis**, and **React + TypeScript**.

Engineered with strict role-based access control (`ADMIN`, `STAFF`, `CUSTOMER`), **Redis caching with signal-driven auto-invalidation**, **DFS category/sub-category hierarchy traversal**, **atomic fixed-stock locking (`select_for_update()`)**, **Stripe Hosted Checkout & bKash Tokenized Checkout (Strategy Pattern)**, **Stripe-style `Idempotency-Key` protection**, **scoped API rate limiting**, and dynamic **NBR VAT / Mushak-6.3 BIN, Service Charge, Delivery Fee & Promo Coupon** billing.

**Tech Stack:** Django 5 · Django REST Framework · SimpleJWT · PostgreSQL / SQLite · Redis 7 (`django-redis`) · Stripe & bKash Gateways · React 18 · TypeScript · TanStack Query · Tailwind CSS · Radix UI / shadcn · Recharts · Docker Compose · Render Blueprint

---

## Live Deployment

- **Live Web App (Frontend):** https://saffron-lounge-ui.onrender.com
- **Interactive API Docs (Swagger UI):** https://saffron-lounge-api.onrender.com/api/docs/
- **Published Postman Documentation:** https://documenter.getpostman.com/view/53341122/2sBYPy3XHE

> Note: Hosted on Render free tier — the first API request after inactivity may take ~30–50 seconds to wake up.

---

## System Architecture & Engineering Design

### 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Clients["Client Layer (React 18 + TypeScript)"]
        Storefront["Customer Storefront (Menu, Cart, Checkout)"]
        POS["Counter POS Terminal (80mm Receipt & KOT)"]
        KDS["Kitchen Display System (Live Timers & Bell)"]
        AdminUI["Admin Console (Analytics, Coupons, Settings)"]
    end

    subgraph API["Django 5 + DRF Application Tier"]
        Throttle["Scoped Rate Limiter & JWT RBAC"]
        Idem["Idempotency-Key Middleware Engine"]
        OrderSvc["Atomic Order, Stock & Tax Service"]
        TreeDFS["Category DFS Tree & Signal Cache Manager"]
        PayCtx["Payment Strategy Context"]
    end

    subgraph Data["Persistence & Cache Layer"]
        PG[("PostgreSQL (Row-Level Locks)")]
        Redis[("Redis 7 Cache (Catalog, KPIs, bKash Token)")]
    end

    subgraph Gateways["External Payment Gateways"]
        Stripe["Stripe Hosted Checkout + Webhook"]
        Bkash["bKash Tokenized Sandbox API"]
    end

    Storefront --> Throttle
    POS --> Throttle
    KDS --> Throttle
    AdminUI --> Throttle
    Throttle --> Idem --> OrderSvc
    Throttle --> TreeDFS
    OrderSvc --> PG
    OrderSvc --> PayCtx
    TreeDFS --> Redis
    TreeDFS --> PG
    PayCtx --> Stripe
    PayCtx --> Bkash
    PayCtx --> Redis
```

### 2. Core Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    USER ||--o| CART : owns
    USER ||--o{ ORDER : places
    USER ||--o{ IDEMPOTENCY_RECORD : scopes
    CATEGORY ||--o{ CATEGORY : "parent / subcategories (DFS)"
    CATEGORY ||--o{ FOOD_ITEM : classifies
    FOOD_ITEM }o--o{ FOOD_ADDON : "reusable M2M library"
    CART ||--o{ CART_ITEM : contains
    FOOD_ITEM ||--o{ CART_ITEM : referenced_by
    RESTAURANT_TABLE ||--o{ ORDER : seats
    COUPON ||--o{ ORDER : discounts
    ORDER ||--|{ ORDER_ITEM : snapshots
    ORDER ||--|| PAYMENT : settles
```

### 3. Idempotent Checkout & Hosted Gateway Payment Flow

```mermaid
sequenceDiagram
    actor C as Customer / Cashier
    participant UI as React SPA / POS
    participant API as Django REST API
    participant R as Redis Cache
    participant DB as PostgreSQL
    participant GW as Stripe / bKash

    C->>UI: Confirm Order (Promo + Dining Mode)
    UI->>API: POST /api/orders/ (Header: Idempotency-Key)
    API->>R: Check cached Idempotency-Key hash
    alt Duplicate Retry
        R-->>API: Cached 201 Order Snapshot
        API-->>UI: 201 Created (X-Idempotent-Replayed: true)
    else First Submission
        API->>DB: SELECT ... FOR UPDATE (FoodItem stock, Table, Coupon)
        API->>DB: Deduct stock_quantity, increment coupon.used_count
        API->>DB: Snapshot Subtotal, Discount, Service Charge, VAT & Delivery Fee
        API->>R: Store Idempotency response + invalidate menu/KPI caches
        API-->>UI: 201 Created (Order + Pending Payment)
    end
    opt Stripe or bKash Selected
        UI->>API: POST /api/payments/initiate/
        API->>R: Reuse cached bKash id_token (55m TTL) if bKash
        API->>GW: Create Hosted Checkout Session / Tokenized Payment
        GW-->>UI: Redirect to Hosted Payment Page
        GW->>API: Webhook / Callback Verification
        API->>DB: Mark Payment Paid + Confirm Order atomically
    end
```

---

## Key Production Features

### Customer Storefront
- **Hierarchical DFS Menu & Fixed Stock Badges:** Browse parent & sub-categories (`GET /api/categories/tree/` powered by DFS + Redis), search/sort dishes, customize with reusable **Add-ons**, and see real-time `Sold Out` / `Only N left` badges for fixed-stock bakery & beverage items.
- **Promo Coupons & Dynamic Tax Preview:** Apply percentage or flat promo codes (`POST /api/coupons/validate/`) at checkout with live preview of Dine-In Service Charge, VAT (Mushak-6.3), and Delivery Fee (with automatic free-delivery threshold).
- **Real Gateway & Sandbox Payments:** Hosted **Stripe Checkout** (with signed webhook & session verification), **bKash Tokenized Checkout** (with 55-minute Redis `id_token` caching and callback execution), plus simulated Card, Mobile Banking, and Cash options — each dynamically toggleable from the Admin panel.
- **Resilient Checkout UX:** Automatic `Idempotency-Key` protection prevents duplicate orders on double-clicks or network retries, and browser-back navigation from external payment gateways safely lands on the live Order Detail bill page.

### Counter POS, Kitchen Display (KDS) & Admin Operations
- **Counter POS Terminal (`/admin/pos`):** Split-pane fixed-viewport counter register for staff and cashiers with category/search filters, add-on customization, fixed-stock guards, percentage & promo-code discounts, BDT/USD quick-tender cash change calculator, and **80mm Thermal Customer Receipt & Kitchen Order Ticket (KOT)** printing.
- **Kitchen Display System (`/admin/kds`):** Real-time 3-column FIFO kitchen prep board (`New / Queued → Cooking / Preparing → Ready for Pickup / Serve`) with live elapsed `MM:SS` timers, overdue alerts, dining-mode filters, and a Web Audio API kitchen service bell chime on newly arrived orders.
- **Dynamic Restaurant Settings (`/admin/settings`):** Configure restaurant branding, currency (`$` USD, `৳` BDT, `€` EUR, `£` GBP), NBR **BIN Number (Mushak-6.3)**, **VAT %**, **Dine-In Service Charge %**, **Delivery Fee**, **Free Delivery Threshold**, and thermal receipt footer without code changes.
- **Catalog, Reusable Add-on Library & Coupons:** Parent/sub-category hierarchy, slide-over Food `Sheet` editor with optional fixed stock (`blank = Unlimited`), shared Add-on Library `Sheet` with search, Promo Coupon CRUD (`/admin/coupons`), multi-row bulk operations, and CSV exports.
- **Caching, Rate Limiting & Observability:** Generation-versioned Redis menu caching + signal invalidation, 60s cached executive dashboard KPIs, DRF scoped throttling on `/api/login/`, `/api/register/`, and checkout endpoints, plus `/api/health/` probing Database and Redis latency.

---

## Project Structure

```text
backend/             Django 5 REST API (accounts, menu, tables, orders, dashboard, config) + Pytest suite
frontend/            React 18 + TypeScript SPA (Storefront, POS, KDS & Admin Console) + Vitest suite
docs/screenshots/    Numbered captures of customer and admin pages
postman/             Git-native Postman v3 collection, environments, and OpenAPI 3.0.3 spec
docker-compose.yml   PostgreSQL 16 + Redis 7 + Django Gunicorn API + React/Vite UI
render.yaml          Render Blueprint (PostgreSQL + Docker API + React Static Site)
```

---

## Getting Started

### Option 1: Docker Compose (PostgreSQL + Redis + Backend + Frontend)

```bash
git clone <your-repo-url>
cd restaurant-management-system
docker compose up --build
```

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:8000/api/
- **Health Probe (DB + Redis):** http://localhost:8000/api/health/
- **Swagger / OpenAPI Docs:** http://localhost:8000/api/docs/

### Option 2: Local Development (Graceful LocMemCache Fallback if Redis is Omitted)

**1. Backend (Python 3.12+):**
```bash
cd backend
python -m venv .venv
# Windows (PowerShell): .\.venv\Scripts\Activate.ps1
# macOS / Linux:        source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # Optional: set DATABASE_URL, REDIS_URL, STRIPE_*, BKASH_*
python manage.py migrate
python manage.py seed_demo_data
python manage.py runserver 8000
```

**2. Frontend (Node.js 18+):**
```bash
cd frontend
cp .env.example .env          # Sets VITE_API_BASE_URL=http://localhost:8000/api
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Demo Accounts & Seeded Promo Codes

Automatically created by `python manage.py seed_demo_data` (also available via quick-fill buttons on `/login`):

| Role | Username | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin@saffronlounge.local` | `Admin@1234` |
| **Staff** | `staff` | `staff@saffronlounge.local` | `Staff@1234` |
| **Customer** | `customer` | `customer@saffronlounge.local` | `Customer@1234` |

**Seeded Promo Codes (Base BDT ৳):** `WELCOME10` (10% off ≥ ৳600), `FEAST15` (15% off ≥ ৳1,500), `SAVE150` (flat ৳150 off ≥ ৳900), `BASHUNDHARA20` (20% off ≥ ৳1,200), `WEEKEND12` (12% off ≥ ৳800).

**Location & Multi-Currency:** Seeded for **Rupayan Shopping Square, Block-G, Basundhara RA, Dhaka - 1229, Bangladesh** with default **BDT (`৳`)** pricing and live multi-currency conversion (`৳ BDT ⇄ $ USD ⇄ € EUR ⇄ £ GBP`).

---

## Key API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health/` | Public | Liveness & latency probe for PostgreSQL/DB and Redis cache |
| `POST` | `/api/register/`, `/api/login/`, `/api/logout/` | Public / Auth | Rate-limited registration, JWT pair issue & token blacklist |
| `GET` | `/api/categories/tree/` | Public | Redis-cached DFS category & sub-category hierarchy tree |
| `GET/POST` | `/api/categories/`, `/api/foods/`, `/api/food-addons/` | Public / Admin | Catalog CRUD, DFS parent filter, fixed stock & reusable add-ons |
| `GET/PATCH` | `/api/settings/` | Public / Admin | Dynamic currency, VAT/BIN (Mushak-6.3), service charge & delivery fees |
| `GET/POST` | `/api/coupons/`, `/api/coupons/validate/` | Admin / Auth | Promo coupon CRUD & live cart/POS discount validation |
| `POST` | `/api/orders/`, `/api/orders/pos/` | Customer / Staff+ | Idempotent (`Idempotency-Key`) atomic checkout & counter POS order |
| `GET/PATCH` | `/api/orders/:id/bill/`, `/api/orders/:id/status/` | Auth / Staff+ | Itemized tax invoice & stock/coupon-restoring status transitions |
| `POST/GET` | `/api/payments/initiate/`, `/api/payments/verify/`, `/api/payments/stripe/webhook/`, `/api/payments/bkash/callback/` | Auth / Gateway | Stripe Hosted Checkout & bKash Tokenized Checkout callbacks |
| `GET` | `/api/dashboard/`, `/api/reports/sales/` | Admin | Redis-cached executive KPIs & date-range sales analytics |

---

## Running Tests

```bash
# Backend (Pytest — 38 integration & concurrency/caching/rate-limit tests)
cd backend && pytest

# Frontend (Vitest + TypeScript & Vite Production Build)
cd frontend && npm test && npm run build

# API Contract Lint & Regression Suite (Postman CLI)
postman collection lint "postman/collections/Saffron Lounge API"
postman collection run "postman/collections/Saffron Lounge API" -e "postman/environments/Local Development.environment.yaml" --env-var "customerPassword=Customer@1234" --env-var "adminPassword=Admin@1234"
```

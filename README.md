# Saffron Lounge — Restaurant Management System

Full-stack restaurant operations, dining table management, and online food ordering platform built with **Django REST Framework** and **React + TypeScript**. Designed with strict role-based access control (`ADMIN`, `STAFF`, `CUSTOMER`), server-verified pricing, atomic order processing, simulated billing, and an executive analytics console.

**Tech Stack:** Django 5 · Django REST Framework · SimpleJWT · PostgreSQL / SQLite · React 18 · TypeScript · TanStack Query · Tailwind CSS · Recharts · Docker · Render Blueprint

---

## Live Deployment

- **Live Web App (Frontend):** https://saffron-lounge-ui.onrender.com
- **Interactive API Docs (Swagger UI):** https://saffron-lounge-api.onrender.com/api/docs/
- **Published Postman Documentation:** https://documenter.getpostman.com/view/53341122/2sBYPy3XHE

> Note: Hosted on Render free tier — the first API request after inactivity may take ~30–50 seconds to wake up.

---

## Key Features

### Customer Storefront
- **Discovery & Menu:** Browse categories, search/sort dishes, view rich-text dish details, and check real-time dining table availability.
- **Cart & Atomic Checkout:** Persistent server-side cart with backend-computed totals; Dine-In (table selection), Takeaway, or Delivery checkout with Cash, Card, or Mobile Banking simulation.
- **Order Tracking & Billing:** Live 5-stage order progress (`Pending → Confirmed → Preparing → Ready → Completed`), printable tax/order bills, and order history.
- **Account & UX:** JWT auth with automatic token refresh, profile/password management, top navigation progress bar, breadcrumbs, and legal policy pages.

### Admin & Staff Operations Console
- **Executive Analytics:** Real-time KPI cards, 7-day revenue trend and order status charts, plus date-filtered sales reports.
- **Catalog Management:** Category CRUD with auto-suggested icons; Food Menu CRUD with image uploads, Tiptap rich-text descriptions, availability toggles, slide-over `Sheet` inspection/editing, and multi-row bulk actions (mark available/unavailable, bulk delete).
- **Orders, Tables & Billing:** Order lifecycle transitions, bulk status updates, live floor table management (`Available`, `Reserved`, `Occupied`), immutable payment ledger with settlement actions, and customer/staff directory with bulk activation/deactivation.
- **Data Tables:** Unified search, filtering, column sorting, pagination, and full-dataset CSV export.

### Business Rules & Security
- Customers only see available dishes and can only view/create their own orders; only Admins manage catalog, users, and billing.
- Checkout ignores client-submitted prices, computes totals server-side, and snapshots `food_name` and `unit_price` onto `OrderItem`.
- Cancelled orders are excluded from revenue metrics and cannot be reopened or paid; completed orders settle pending bills and free occupied tables.

---

## Project Structure

```text
backend/             Django REST API (accounts, menu, tables, orders, dashboard) + Pytest suite
frontend/            React + TypeScript SPA (customer storefront & admin console) + Vitest suite
docs/screenshots/    Numbered captures of customer and admin pages
postman/             Postman v3 collection (54 endpoints), environments, and OpenAPI spec
render.yaml          Render Blueprint (PostgreSQL + Docker API + React Static Site)
```

**Core Models:** `User`, `Category`, `FoodItem`, `RestaurantTable`, `Cart`, `CartItem`, `Order`, `OrderItem`, `Payment`

---

## Getting Started

### Option 1: Docker Compose (Recommended)

```bash
git clone <your-repo-url>
cd restaurant-management-system
docker compose up --build
```

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:8000/api/
- **Swagger / OpenAPI Docs:** http://localhost:8000/api/docs/

### Option 2: Local Development (Two Terminals)

**1. Backend (Python 3.12+):**
```bash
cd backend
python -m venv .venv
# Windows (PowerShell): .\.venv\Scripts\Activate.ps1
# macOS / Linux:        source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # Leave DATABASE_URL empty for SQLite, or set a PostgreSQL URL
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

## Demo Accounts

Automatically created by `python manage.py seed_demo_data` (also available via quick-fill buttons on `/login`):

| Role | Username | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin@saffronlounge.local` | `Admin@1234` |
| **Staff** | `staff` | `staff@saffronlounge.local` | `Staff@1234` |
| **Customer** | `customer` | `customer@saffronlounge.local` | `Customer@1234` |

---

## Screenshots

All application screenshots are in [`docs/screenshots/`](docs/screenshots/).

---

## Key API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/register/`, `/api/login/`, `/api/logout/` | Public / Auth | Registration, JWT pair issue, token blacklist |
| `GET/PATCH` | `/api/profile/` | Authenticated | View or update user profile |
| `GET/POST` | `/api/categories/`, `/api/foods/` | Public / Admin | Browse available catalog or manage items |
| `POST` | `/api/foods/bulk-delete/`, `/api/foods/bulk-availability/` | Admin | Atomic bulk delete & availability toggle |
| `GET/PATCH` | `/api/tables/`, `/api/tables/:id/status/` | Public / Staff+ | Dining floor tables & status updates |
| `GET/POST` | `/api/cart/`, `/api/cart/items/` | Customer | Server-persisted cart & quantity management |
| `GET/POST` | `/api/orders/`, `/api/orders/:id/bill/` | Auth / Customer | List/place orders & fetch itemized bill |
| `PATCH/POST` | `/api/orders/:id/status/`, `/api/orders/bulk-status/` | Staff / Admin | Order lifecycle & atomic bulk transitions |
| `GET/PATCH` | `/api/payments/`, `/api/customers/`, `/api/customers/bulk-status/` | Admin | Payment ledger & user directory |
| `GET` | `/api/dashboard/`, `/api/reports/sales/` | Admin | Executive KPIs & date-range sales analytics |

---

## Running Tests

```bash
# Backend (Pytest)
cd backend && pytest

# Frontend (Vitest + Production Type-check/Build)
cd frontend && npm test && npm run build

# API Contract & Regression Suite (Postman CLI)
postman collection run "postman/collections/Saffron Lounge API" -e "postman/environments/Local Development.environment.yaml" --env-var "customerPassword=Customer@1234" --env-var "adminPassword=Admin@1234"
```

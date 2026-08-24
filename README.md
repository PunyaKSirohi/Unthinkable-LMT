# Last-Mile Delivery Tracker

A role-based logistics and delivery tracking platform featuring dynamic volumetric rate calculation, deterministic pincode-to-zone resolution, a 3-tier auto-assignment engine with live GPS ranking, append-only immutable tracking history, and customer reschedule flows.

---

## 🛠 Tech Stack

- **Backend**: Django 5 + Django REST Framework (Python 3.12+ / 3.14)
- **Database**: PostgreSQL / SQLite (via Django ORM with atomic transactions & `select_for_update`)
- **Authentication**: `djangorestframework-simplejwt` (Access + Refresh Token rotation, role claims)
- **Frontend**: React 18/19 + TypeScript + Vite
- **Styling**: Tailwind CSS & Modern Vanilla CSS Design System with Glassmorphism
- **Notifications**: Synchronous `NotificationService` with SMTP Email Provider, SMS Provider interface, and `NotificationLog` audit trail
- **Testing**: `pytest-django` (20/20 unit & end-to-end test suites passing)

---

## 🚀 Local Setup & Quickstart

### Prerequisites
- Python 3.12+ (or 3.10+)
- Node.js 18+ and npm

### 1. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create & activate virtual environment (Windows PowerShell)
python -m venv venv
.\venv\Scripts\Activate.ps1

# Install backend dependencies
pip install -r requirements.txt

# Run migrations
python manage.py makemigrations
python manage.py migrate

# Seed complete demo data (Zones, Rates, Users, and Sample Orders)
python manage.py seed_demo_data

# Run Django development server (Port 8000)
python manage.py runserver
```

### 2. Frontend Setup

```bash
# In a new terminal, navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Start Vite dev server (Port 5173)
npm run dev
```

Visit **`http://localhost:5173`** in your browser.

---

## 🔑 Seed & Demo Login Credentials

The seed command creates predefined accounts with sample orders in different states:

| Role | Email | Password | Details |
|---|---|---|---|
| **Admin** | `admin@lastmile.test` | `AdminPass123!` | Full operations control, rate cards, zones, overrides |
| **Agent (Central 1)** | `agent1@lastmile.test` | `AgentPass123!` | Operating in Chennai Central (CHN-C), Capacity: 5 |
| **Agent (Central 2)** | `agent2@lastmile.test` | `AgentPass123!` | Operating in Chennai Central (CHN-C), Capacity: 5 |
| **Agent (South 1)** | `agent3@lastmile.test` | `AgentPass123!` | Operating in Chennai South (CHN-S), Capacity: 5 |
| **Agent (South 2)** | `agent4@lastmile.test` | `AgentPass123!` | Operating in Chennai South (CHN-S), Capacity: 5 |
| **Customer 1** | `customer1@lastmile.test` | `CustPass123!` | Standard customer account (Priya Sharma) |
| **Customer 2** | `customer2@lastmile.test` | `CustPass123!` | Has a failed order awaiting reschedule (Rohit Verma) |
| **Customer 3** | `customer3@lastmile.test` | `CustPass123!` | Has a delivered order with full tracking history (Meera) |

> 💡 **Demo Role Quick-Switcher**: The top navigation bar includes instant 1-click login buttons for Admin, Agent, and Customer accounts.

---

## 🌐 Environment Variables (`.env.example`)

Create a `.env` file in `backend/`:

```env
DEBUG=True
SECRET_KEY=django-insecure-lastmile-tracker-secret-key-change-in-production
ALLOWED_HOSTS=localhost,127.0.0.1,0.0.0.0,*
DATABASE_URL=sqlite:///db.sqlite3
SIMPLE_JWT_ACCESS_LIFETIME_MINUTES=60
SIMPLE_JWT_REFRESH_LIFETIME_DAYS=7
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_HOST_USER=
EMAIL_HOST_PASSWORD=
EMAIL_USE_TLS=True
DEFAULT_FROM_EMAIL="Last-Mile Tracker <no-reply@lastmile.test>"
SMS_PROVIDER=NONE
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
VOLUMETRIC_DIVISOR=5000
FRONTEND_URL=http://localhost:5173
```

---

## 📐 Core Architecture & Business Logic

### 1. Rate Calculation Engine
Pricing is 100% data-driven and fail-closed:
1. **Zone Resolution**: Maps `pickup_pincode` and `drop_pincode` to zones via the `pincodes` database table. Rejects unmapped PINs with `422 PINCODE_NOT_SERVICEABLE`.
2. **Volumetric Weight**: Computes $\text{volumetric} = (L \times B \times H) / 5000$. Rounds both actual and volumetric weight up to the nearest 0.5 kg slab. The maximum is taken as $\text{chargeable\_weight\_kg}$.
3. **Rate Card Lookup**:
   - If intra-zone ($\text{pickup\_zone} = \text{drop\_zone}$): Fetches active `RateCard` for that zone & order type (`B2B`/`B2C`).
   - If inter-zone: Fetches directional `InterZoneRate` for $(\text{origin\_zone}, \text{destination\_zone})$.
4. **Freight Calculation**:
   $$\text{extra\_weight} = \max(0, \text{chargeable\_weight} - \text{base\_weight})$$
   $$\text{extra\_units} = \lceil \text{extra\_weight} / 0.5 \rceil$$
   $$\text{freight\_charge} = \max(\text{base\_charge} + (\text{extra\_units} \times 0.5 \times \text{per\_kg\_rate}), \text{min\_charge})$$
5. **COD Surcharge**:
   - If `PREPAID`: ₹0.
   - If `COD`: Computes `FLAT` fee or `PERCENT` of freight charge ($\ge \text{min\_surcharge}$).
6. **Two-Phase Quoting & Confirming**:
   - `POST /api/orders/quote` computes charge without DB write and returns a signed `quote_token` (10-minute expiry).
   - `POST /api/orders/` confirms the order using the exact snapshotted pricing.

### 2. Tiered Auto-Assignment Engine
Guarantees orders are not left unassigned due to sparse local coverage:
- **Tier 1 (Home Zone)**: Agents whose `home_zone_id` matches the pickup zone, are `AVAILABLE`, active, and have active orders $< \text{max\_active\_orders}$.
- **Tier 2 (Adjacent Zones)**: If Tier 1 is empty, expands search to agents in contiguous zones mapped in `ZoneAdjacency`.
- **Tier 3 (System-wide Fallback)**: If Tier 2 is empty, considers all available agents system-wide.
- **Within-Tier Ranking**:
  1. Haversine GPS distance from agent's last known coordinates to pickup location (ascending).
  2. Current active order count (tie-breaker for load balancing).
  3. Longest idle since last status update.
- **Concurrency Safety**: Atomic `select_for_update()` transaction prevents race conditions pushing agents over capacity.

### 3. State Machine & Immutable Tracking
- **Valid Transition Matrix**:
  - `CREATED` $\rightarrow$ `ASSIGNED`, `CANCELLED`
  - `ASSIGNED` $\rightarrow$ `PICKED_UP`, `CANCELLED`
  - `PICKED_UP` $\rightarrow$ `IN_TRANSIT`, `FAILED`
  - `IN_TRANSIT` $\rightarrow$ `OUT_FOR_DELIVERY`, `FAILED`
  - `OUT_FOR_DELIVERY` $\rightarrow$ `DELIVERED`, `FAILED`
  - `FAILED` $\rightarrow$ `RESCHEDULED`
  - `RESCHEDULED` $\rightarrow$ `ASSIGNED`
- **Immutable Tracking**: Every change appends a row to `order_status_history` with actor, timestamp, reason, and structured failure reason codes (`CUSTOMER_UNAVAILABLE`, `ADDRESS_NOT_FOUND`, `CUSTOMER_REFUSED`, `PACKAGE_DAMAGED`, `COD_PAYMENT_ISSUE`, `OTHER`).
- **Admin Override**: Admins can override status with mandatory audit reason logging. `DELIVERED` and `CANCELLED` remain terminal.

---

## 📡 API Specification Summary

### Auth
- `POST /api/auth/register` — Customer self-registration
- `POST /api/auth/login` — Returns access token + sets refresh token
- `POST /api/auth/refresh` — Rotates access token
- `POST /api/auth/logout` — Invalidates session
- `GET /api/auth/me` — Current authenticated profile

### Zones
- `GET /api/zones/` — List all active operating zones
- `POST /api/zones/` — Create new zone (Admin)
- `GET /api/zones/pincode/:pincode` — Live PIN serviceability lookup
- `POST /api/zones/:id/pincodes` — Assign PIN codes to zone (Admin)
- `DELETE /api/zones/:id/pincodes/:pincode` — Remove PIN code mapping (Admin)
- `POST /api/zones/adjacency` — Configure Tier-2 adjacent zone pairs (Admin)

### Rate Cards & COD
- `GET /api/rate-cards` — List intra & inter-zone versioned rate cards
- `POST /api/rate-cards/intra-zone` — Create intra-zone rate card (Admin)
- `POST /api/rate-cards/inter-zone` — Create inter-zone directional rate (Admin)
- `POST /api/rate-cards/inter-zone/:id/mirror` — Mirror rate to reverse direction (Admin)
- `GET /api/cod-rules` — List COD surcharge rules
- `POST /api/cod-rules` — Create COD surcharge rule (Admin)

### Delivery Agents
- `GET /api/agents/` — List agents with live active order count (Admin)
- `POST /api/agents/` — Provision new agent user & profile (Admin)
- `GET /api/agents/me/profile` — Fetch current agent profile
- `PATCH /api/agents/:id/availability` — Toggle `AVAILABLE` / `OFFLINE` (Agent self / Admin)
- `PATCH /api/agents/:id/location` — Update GPS coordinates (Agent self)
- `PATCH /api/agents/:id` — Update zone and capacity cap (Admin)

### Orders
- `POST /api/orders/quote` — Phase 1: Compute rate breakdown & issue 10-min `quote_token`
- `POST /api/orders/` — Phase 2: Confirm order placement & trigger auto-assignment
- `GET /api/orders/` — Customer's own orders
- `GET /api/orders/agent/mine` — Agent's assigned deliveries queue
- `GET /api/orders/admin/all` — Full filterable operational table (Admin)
- `GET /api/orders/:id` — Full order detail & breakdown
- `GET /api/orders/:id/tracking` — Customer-safe immutable timeline
- `POST /api/orders/:id/assign` — Manual dispatch with optional `force` bypass (Admin)
- `POST /api/orders/:id/auto-assign` — Re-trigger 3-tier assignment engine on demand (Admin)
- `PATCH /api/orders/:id/status` — Advance status with reason/failure code (`?override=true` for Admin)
- `POST /api/orders/:id/reschedule` — Book future delivery date for failed attempt
- `POST /api/orders/:id/cancel` — Cancel pre-pickup order

---

## 🧪 Testing & Verification

Run the complete backend test suite:

```bash
cd backend
.\venv\Scripts\pytest
```

Run the frontend production build check:

```bash
cd frontend
npm run build
```

---

## 📝 Known Limitations

- **SMS Provider**: Defaults to `NONE` logging mode if Twilio / Fast2SMS credentials are not configured in `.env`. Email notifications run via standard Django email backend (`console.EmailBackend` in development).
- **Adjacency Configuration**: Zone adjacency is admin-configured rather than geometric polygon GIS calculations, ensuring 100% deterministic and cost-free zone operations.

# IQ Commission Management System

A production-ready Sales Commission Management System for IQ (B2B project sales / system integrator model).

## Quick Start

### Option A — Docker Compose (recommended)

```bash
# Clone and enter the directory
cd iq-commission

# Copy environment file
cp .env.example .env

# Start the database + app
docker compose up --build

# The app will automatically run migrations and seed demo data
# Open http://localhost:3000
```

### Option B — Local Development

**Prerequisites:** Node.js 20+, PostgreSQL 14+

```bash
# Install dependencies
npm install

# Set up environment
cp .env.example .env
# Edit .env and set DATABASE_URL to your Postgres connection string

# Run database migrations
npx prisma migrate dev --name init

# Seed demo data
npm run db:seed

# Start dev server
npm run dev

# Open http://localhost:3000
```

## Demo Login Credentials

| Email | Password | Role |
|-------|----------|------|
| admin@iq.qa | Password123! | Admin (full access) |
| finance@iq.qa | Password123! | Finance (approve deals, payout runs) |
| salesops@iq.qa | Password123! | Sales Ops (manage targets, deals) |
| manager@iq.qa | Password123! | Sales Manager (view team, deals) |
| ahmed@iq.qa | Password123! | Rep (own deals only) |
| sara@iq.qa | Password123! | Rep (own deals only) |
| omar@iq.qa | Password123! | Rep (own deals only) |

## Demo Scenarios Loaded

| # | Deal | Rep | Status | Key Feature |
|---|------|-----|--------|-------------|
| 1 | SCADA Upgrade (Qatar Gas) | Ahmed | Active | 28% GM → 2.5%, 105% Q-attainment → 1.25x, 70% collected |
| 2 | Hospital IT (HMC) | Sara | Active | 32% GM → 3.0%, 160% Q-attainment → 1.5x, 100% collected |
| 3 | Passenger Counting (Qatar Rail) | Omar | Active | 17% GM → 1.5%, 65% attainment → 1.0x, only 40% collected (aging) |
| 4 | Port Surveillance (Mwani) | Ahmed | **Cancelled** | Clawback QAR 6,500 generated |
| 5 | Traffic Mgmt (Ashghal) | Ahmed | **Closed Out** | Margin true-up: 26%→18% GM, adjustment –QAR 41,250 |
| 6 | Refinery Safety (Qatar Gas) | Sara | Pending Approval | Milestone-based payments, awaiting Finance |

**Payout Runs:**
- March 2025 — LOCKED — QAR 60,050 (upfront commissions)
- May 2025 — APPROVED — QAR 107,620 (post-collection + clawbacks + true-up)

## How to Run Tests

```bash
npm test
# or with coverage:
npm test -- --coverage
```

The commission engine tests cover:
- NCV calculation
- Margin tier rate lookup (all tiers)
- Quarterly accelerator lookup (all tiers)
- Annual bonus lookup
- Full commission computation with accelerators
- Milestone-based collection
- True-up calculations
- Cancellation clawback
- Bad debt clawback
- End-to-end scenarios

## System Architecture

```
iq-commission/
├── prisma/
│   ├── schema.prisma        # Full database schema
│   └── seed.ts              # Demo data with all scenarios
├── src/
│   ├── lib/
│   │   ├── commission-engine.ts   # Pure commission calculation functions
│   │   ├── prisma.ts              # Database client singleton
│   │   ├── auth.ts                # NextAuth configuration
│   │   ├── audit.ts               # Audit log helper
│   │   └── utils.ts               # Shared utilities
│   ├── app/
│   │   ├── api/                   # REST API routes
│   │   │   ├── deals/             # Deal CRUD + approve/cancel/closeout
│   │   │   ├── collections/       # Collections + CSV import
│   │   │   ├── commission-plans/  # Plan versioning
│   │   │   ├── payout-runs/       # Generate, approve, export
│   │   │   ├── targets/           # Rep targets
│   │   │   ├── adjustments/       # Clawbacks, true-ups, manual
│   │   │   ├── dashboard/         # KPI aggregates
│   │   │   └── users/             # User management
│   │   └── (dashboard)/           # Protected UI pages
│   ├── components/                # Reusable React components
│   └── __tests__/
│       └── commission-engine.test.ts
└── templates/
    ├── deals-import-template.csv
    ├── collections-import-template.csv
    └── targets-import-template.csv
```

## Commission Rules (Configurable in UI)

All rules are stored in the database and editable via **Plans & Settings**. No hardcoded rates.

### Margin Tiers (default)

| Gross Margin % | Commission Rate |
|---------------|-----------------|
| < 15% | 0% |
| 15% – 19.99% | 1.5% |
| 20% – 24.99% | 2.0% |
| 25% – 29.99% | 2.5% |
| ≥ 30% | 3.0% |

### Quarterly Accelerator (default)

| Quarterly Attainment | Multiplier |
|---------------------|------------|
| < 90% | 1.0× |
| 90% – 99% | 1.1× |
| 100% – 119% | 1.25× |
| ≥ 120% | 1.5× |

### Annual Overachievement Bonus (default)

| Annual Attainment | Bonus (% of annual earned) |
|-------------------|---------------------------|
| 100% – 109% | +5% |
| 110% – 124% | +10% |
| ≥ 125% | +15% |

### Payout Timing (default)

- **20% Upfront** at contract signature (after Finance approval)
- **80% Post-collection** paid pro-rata as cash is received

## Admin Guide for Finance / Sales Ops

### Approving a Deal

1. Go to **Deals** → find deals with "Pending Approval" status.
2. Click the deal title to open the detail page.
3. Review: NCV, pass-through breakdown, Bid GM%, payment schedule.
4. Click **Approve** to activate the deal and trigger commission calculation.
5. The system automatically creates a commission snapshot locked to the current plan.

### Recording a Collection

1. Go to **Collections** → **Add Collection** (or import CSV).
2. Select the deal, enter the date, amount, and payment reference.
3. The system automatically updates the post-collection commission payable.

### Generating a Payout Run

1. Go to **Payout Runs** → **Generate New Run**.
2. Select the month and year.
3. Click **Generate** to calculate all line items:
   - Upfront amounts for newly approved deals.
   - Post-collection amounts based on cash received.
   - Any approved adjustments (clawbacks, true-ups).
4. Review line items per rep.
5. Click **Submit for Approval** → Finance user approves → **Lock** when payment is processed.
6. Export to CSV/Excel for payroll processing.

### Cancelling a Deal

1. Open the deal → click **Cancel Deal**.
2. Enter cancellation date and reason.
3. The system automatically creates a clawback adjustment for any upfront already paid.
4. The clawback appears in the next payout run as a negative line item.

### Closing Out a Deal (Final Margin)

1. Open an Active deal → click **Close Out**.
2. Enter the **Final GM%** (actual gross margin after project completion).
3. If final GM% is in a lower tier than bid GM%, a true-up adjustment is created automatically.
4. Flag whether the deterioration was due to sales concessions (triggers rep adjustment) or operational factors (may be excluded per policy).
5. Finance approves the true-up → it appears in the next payout run.

### Changing Commission Rates

1. Go to **Plans & Settings**.
2. Click **New Plan Version** — this creates a new versioned plan without affecting historical deals.
3. Adjust margin tiers, accelerators, annual bonuses, and payout split.
4. Set the effective date — deals closed from that date onward use the new plan.
5. Existing deals retain their original plan snapshot.

### Setting Rep Targets

1. Go to **Targets** → **Add Target**.
2. Select rep, period (Quarterly / Annual), year, quarter, and amount.
3. Or import via CSV using the template in `/templates/targets-import-template.csv`.

## CSV Import Formats

### Deal Import (`templates/deals-import-template.csv`)

| Column | Description |
|--------|-------------|
| title | Deal name |
| account_name | Client name (auto-created if not found) |
| rep_email | Rep's email address (must exist) |
| contract_value | Total contract value in currency |
| pass_through | Total pass-through costs |
| taxes | Applicable taxes (0 if none) |
| cogs | Cost of goods sold |
| bid_gm_pct | Bid gross margin as % (e.g., 25 for 25%) |
| currency | QAR, USD, EUR, etc. |
| close_date | YYYY-MM-DD |
| payment_schedule_type | PRO_RATA or MILESTONE |
| notes | Optional notes |
| hardware_cost | Pass-through breakdown |
| software_licenses_cost | Pass-through breakdown |
| subcontractor_cost | Pass-through breakdown |
| shipping_cost | Pass-through breakdown |
| authority_fees_cost | Pass-through breakdown |

### Collections Import (`templates/collections-import-template.csv`)

| Column | Description |
|--------|-------------|
| deal_id | Deal ID from the system |
| date | Payment date (YYYY-MM-DD) |
| amount | Amount received |
| method | Bank Transfer / Cheque / etc. |
| reference | Bank/payment reference |
| invoice_ref | Invoice number |
| notes | Optional |

## Role Permissions

| Feature | Admin | Finance | Sales Ops | Sales Manager | Rep |
|---------|-------|---------|-----------|---------------|-----|
| Approve deals | ✓ | ✓ | ✓ | — | — |
| Cancel deals | ✓ | ✓ | ✓ | — | — |
| Close out deals | ✓ | ✓ | — | — | — |
| Manage plans | ✓ | ✓ | — | — | — |
| Approve payouts | ✓ | ✓ | — | — | — |
| Lock payouts | ✓ | — | — | — | — |
| Manage users | ✓ | — | — | — | — |
| View all deals | ✓ | ✓ | ✓ | ✓ | Own only |
| View audit log | ✓ | ✓ | ✓ | — | — |
| Set targets | ✓ | ✓ | ✓ | — | — |

## Environment Variables

| Variable | Description |
|----------|-------------|
| DATABASE_URL | PostgreSQL connection string |
| NEXTAUTH_URL | App URL (e.g., http://localhost:3000) |
| NEXTAUTH_SECRET | Random secret for session signing (32+ chars) |
| NODE_ENV | development or production |

## Technology Stack

- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS
- **Backend:** Next.js API Routes, Zod validation
- **Database:** PostgreSQL 16 + Prisma ORM
- **Auth:** NextAuth.js (credentials provider)
- **Tests:** Jest + ts-jest
- **Export:** CSV generation, Excel via xlsx library
- **Containers:** Docker Compose

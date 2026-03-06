# Campaign Tracker

Internal MVP for tracking neighborhood postcard campaigns and ZIP-based Meta ad campaigns for pest control clients.

## What It Does

- **Service Triggers** — Each completed service address triggers a 3-postcard sequence to 15 neighbors and a ZIP-based Meta campaign.
- **ZIP Campaign Grouping** — Campaigns are grouped by client + ZIP + campaign type. New triggers auto-link to existing campaigns and extend their end dates if needed.
- **Budget Forecasting** — Projects postcard and Meta spend by month, with warnings at 80% and 100% of budget.
- **Budget Impact Preview** — Before saving a new trigger, shows the exact budget impact including any campaign extensions.

## Stack

- **Next.js 14** (App Router, TypeScript)
- **Prisma** with SQLite
- **Tailwind CSS**

## Setup

### 1. Install dependencies

```bash
cd campaign-tracker
npm install
```

### 2. Set up the database

```bash
# Run migrations (creates the SQLite database)
npx prisma migrate dev --name init

# Generate Prisma client
npx prisma generate
```

### 3. Seed sample data

```bash
npm run db:seed
```

This creates:
- **2 clients**: Green Pest Pro and BugOff Solutions
- **11 service triggers** across multiple ZIP codes
- **5 ZIP campaigns** with realistic extension history
- **4 campaign extensions** demonstrating the extension logic
- Activity logs and timeline data

### 4. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### All-in-one setup

```bash
npm run setup
```

---

## Business Rules Implemented

### Service Trigger Timing
- Day 0 = service date / postcard order date
- Day 7 = Postcard 1 expected delivery
- Day 14 = Postcard 2 expected delivery
- Day 21 = Postcard 3 expected delivery
- Day 28 = Standard campaign end date

### ZIP Campaign Extension Logic
When a new trigger is added:
1. Search for an existing campaign where: same client + ZIP + type AND (status is active/scheduled OR ended within last 14 days)
2. If none: create a new campaign
3. If found: link the trigger, increment trigger count, and extend the end date if `trigger.serviceDate + 28 > current end date`

### Budget Forecasting
- **Postcards**: `total_postcards × unit_cost`, billed in the month of the postcard order date
- **Meta**: `active_days_in_month × daily_ad_budget`, prorated across months for campaigns that span month boundaries
- **Warnings**: Yellow at 80%, Red at 100% of budget

---

## Database Commands

```bash
npm run db:seed       # Seed sample data
npm run db:studio     # Open Prisma Studio (DB browser)
npm run db:reset      # Reset and re-seed
```

---

## Pages

| Page | Path |
|------|------|
| Dashboard | `/` |
| Service Triggers | `/triggers` |
| ZIP Campaigns | `/campaigns` |
| Campaign Detail | `/campaigns/[id]` |
| Client Settings | `/clients` |
| Reports | `/reports` |

---

## Key Files

```
src/
  lib/
    business-logic.ts   ← All campaign extension + forecasting logic
    prisma.ts           ← Prisma client singleton
    utils.ts            ← Date/currency formatting helpers
  app/
    page.tsx            ← Dashboard
    triggers/           ← Service triggers list + add modal
    campaigns/          ← ZIP campaigns list + detail page
    clients/            ← Client settings
    reports/            ← Forecast reports
    api/                ← REST API routes
  components/
    triggers/
      add-trigger-modal.tsx  ← Multi-step form with budget preview
    ui/                 ← Badge, Card, Modal, ProgressBar components
prisma/
  schema.prisma         ← Database schema
  seed.ts               ← Sample data
```

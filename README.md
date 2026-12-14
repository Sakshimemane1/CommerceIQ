# CommerceIQ — Enterprise E-Commerce Analytics & Customer Intelligence Platform

**Turn E-commerce Data Into Business Decisions.**

CommerceIQ is a production-hardened, full-stack business intelligence web application built for data analysts, business analysts, product analysts, and e-commerce operations teams analyzing the **Olist Brazilian E-Commerce** relational schema. It pairs a grain-safe TypeScript analytics engine with multi-CSV schema profiling, referential data-quality reconciliation, deterministic RFM & cohort customer intelligence, and a strictly grounded server-side Gemini AI Business Analyst.

---

## 1. Business Problem

Marketplace teams frequently analyze multi-table e-commerce exports (orders, line items, split payments, customer master records, products, sellers, geolocation, and reviews) using ad-hoc spreadsheet merges or naive SQL `LEFT JOIN` queries. Without strict grain isolation and referential auditing, three silent failure modes distort executive reporting:

1. **One-to-Many Join Multiplication**: Joining an order with 3 items, 2 split payments, and 2 reviews produces 12 rows, inflating item sales and order counts by 4x–12x.
2. **Inconsistent Metric Definitions**: Mixing gross item price, freight charges, canceled/unavailable orders, and unsettled payment records skews Average Order Value (AOV) and revenue reporting.
3. **Unverified Data Quality**: Duplicate composite keys, orphan foreign keys, missing delivery timestamps, and impossible chronological sequences go unnoticed until stakeholders challenge dashboard numbers.

---

## 2. Project Objectives

- Provide a **single source of truth** where every KPI card, chart, filtered CSV export, and AI summary reads from one audited TypeScript analytics engine (`computeAnalytics`).
- Enforce **grain-safe aggregation** across all 9 Olist tables so order, item, payment, review, and customer (`customer_unique_id`) metrics reconcile exactly.
- Surface **transparent data governance** via an interactive KPI Dictionary and Data Quality Center with before-and-after source reconciliation.
- Ship a **secure, deployment-ready Node.js + React architecture** with strict API validation, zero client-side secret exposure, and automated regression testing.

---

## 3. Key Capabilities

- **Multi-CSV Upload & Schema Validation Wizard**: Automatically identifies all 9 Olist CSV tables by column signature (even if renamed), enforces extension/size/header safety limits, infers column types, previews the first 10 rows, streams large geolocation files into ZIP-state centroids, and replaces the active dataset without silent fallback.
- **Explicit Synthetic Demo Mode**: Ships with a deterministic, seeded synthetic Olist-schema generator (~2,200+ orders with intentional quality anomalies) clearly labeled **Synthetic Demo Mode** until user CSVs are loaded.
- **Grain-Safe Centralized Analytics Engine**: Pre-aggregates `order_items`, `order_payments`, and `order_reviews` independently at order/item grain to eliminate Cartesian join inflation.
- **12 Analytical & Governance Modules**:
  1. **Overview**: Executive KPIs, monthly item sales & order volume trends, interactive category/state cross-filtering, order status breakdown, and repeat-purchase rate trend.
  2. **Revenue Analytics**: Item sales vs. freight economics, settled payment methods, installment distribution, and state/category revenue shares.
  3. **Customer Intelligence**: Deterministic RFM segmentation (explicit reference date + midpoint tie-handling), cohort retention matrix & weighted curve, New vs. Returning analysis, repeat frequency histogram, and Pareto concentration.
  4. **Product Analytics**: Category contribution, month-over-month (MoM) growth comparison, average item price, freight-to-price intensity, and side-by-side category comparator.
  5. **Seller Analytics**: Seller leaderboard, Top 5 / Top 10 / Top 20% Pareto concentration, delivery SLA compliance, and review scores.
  6. **Delivery & Operations**: Actual vs. estimated delivery SLA analysis, delay histogram, and audit of delivered orders missing timestamps.
  7. **Customer Reviews**: Rating distribution, monthly trends, SLA correlation breakdown, and deterministic bilingual keyword indicators.
  8. **KPI Dictionary**: Searchable governance catalog documenting business definitions, formulas, source tables, exclusions, null handling, and caveats.
  9. **Data Explorer**: Interactive raw table browser across all 9 tables with deferred search, column filtering, sorting, pagination, and filtered CSV export.
  10. **Data Quality**: Weighted Data Quality Score, before-and-after source reconciliation, column missingness audit, referential integrity checks, impossible sequence detection, and downloadable DQ CSV report.
  11. **Reports & Exports**: Filtered CSV exports and print-ready executive briefing.
  12. **Settings**: Active dataset inspector and interactive 10-test automated analytical validation runner.
- **Grounded AI Business Analyst (Server-Side)**: Optional natural-language Q&A powered by Gemini (`gemini-4-hydrogen`) via Express `POST /api/analyst`, strictly grounded in computed summary JSON with origin validation, payload caps, 25s upstream timeouts, sanitized errors, and per-IP rate limiting.

---

## 4. Screenshots

> Capture screenshots from your running deployment (`http://localhost:3000`) and place them under `docs/screenshots/` for portfolio presentation:

| View | File Path | Description |
| :--- | :--- | :--- |
| **Executive Overview** | `docs/screenshots/01-overview.png` | Global filters, KPI cards with formula tooltips, monthly sales & status charts |
| **Customer Intelligence** | `docs/screenshots/02-customer-intelligence.png` | Deterministic RFM segments, weighted retention curve & cohort heatmap |
| **Data Quality Center** | `docs/screenshots/03-data-quality-reconciliation.png` | Weighted DQ score, column missingness & before/after source reconciliation |
| **CSV Upload Wizard** | `docs/screenshots/04-upload-wizard.png` | Multi-file Olist CSV signature detection, schema validation & 10-row preview |

---

## 5. Tech Stack

- **Frontend**: React 19, TypeScript 7, Tailwind CSS v4, Recharts, Lucide Icons, PapaParse
- **Backend**: Node.js (`>=22.18.0`), Express 4 (`server.ts`), `@google/genai` (`gemini-4-hydrogen`), `dotenv`
- **Build & Test Tooling**: Vite 8, `tsx`, TypeScript Compiler (`tsc --noEmit`)

---

## 6. Architecture Overview

CommerceIQ uses a client-compute + hardened server-proxy architecture:

```mermaid
flowchart LR
  subgraph Browser["Browser Client (React 19 + TypeScript)"]
    UI["12 Dashboard Views & Export Tools"]
    Wizard["CSV Upload & Validation Wizard<br/>(PapaParse + Geolocation Compaction)"]
    Engine["Centralized Analytics Engine<br/>(Grain-Safe KPI, RFM, Cohort, DQ)"]
    Memory["In-Memory Dataset Store<br/>(Zero Server File Retention)"]

    Wizard --> Memory
    Memory --> Engine
    Engine --> UI
  end

  subgraph Server["Node.js + Express Server (server.ts)"]
    Static["Static SPA Assets (dist/)<br/>[Production Mode]"]
    Health["GET /api/health"]
    Analyst["POST /api/analyst<br/>(Origin Check, Rate Limit, 25s Timeout)"]
  end

  Gemini["Google Gemini API<br/>(gemini-4-hydrogen)"]

  UI -- "HTTPS / JSON (Computed Summary Only)" --> Analyst
  Analyst -- "Server-Side GEMINI_API_KEY" --> Gemini
  Browser -- "SPA Load" --> Static
  Browser -- "Readiness Probe" --> Health
```

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for module responsibilities, join isolation internals, and security guardrails.

---

## 7. Data Model & Olist Relationships

CommerceIQ models the full 9-table Olist relational schema:

| Table | Primary Key | Foreign Keys & Cardinality | Role in CommerceIQ |
| :--- | :--- | :--- | :--- |
| `orders` | `order_id` | `customer_id` → `customers` (N:1) | Core order lifecycle, timestamps & status eligibility |
| `order_items` | `(order_id, order_item_id)` | `order_id` → `orders`, `product_id` → `products`, `seller_id` → `sellers` (N:1) | Item price, freight value & product/seller attribution |
| `order_payments` | `(order_id, payment_sequential)` | `order_id` → `orders` (N:1) | Payment methods, installments & settled payment value |
| `order_reviews` | `(review_id, order_id)` | `order_id` → `orders` (N:1) | Review scores, timestamps & comment indicators |
| `customers` | `customer_id` | Maps to `customer_unique_id` (N:1 person) | True repeat-buyer identity & customer state/city |
| `products` | `product_id` | `product_category_name` → `translation` (N:1) | Product metadata & category mapping |
| `sellers` | `seller_id` | `seller_zip_code_prefix` | Seller geography & fulfillment SLA attribution |
| `geolocation` | Zip/Lat/Lng rows | Grouped by `geolocation_state` | State centroid coordinates (stream-compacted on large uploads) |
| `category_translation` | `product_category_name` | Maps Portuguese → English names | Normalized English category labels |

See [`DATA_DICTIONARY.md`](./DATA_DICTIONARY.md) for column-level schema details.

---

## 8. KPI Definitions & Analytical Caveats

All 14 platform KPIs are formally specified in [`KPI_DICTIONARY.md`](./KPI_DICTIONARY.md) and inside the in-app **KPI Dictionary** view:

- **Item Sales (`totalItemSales`)**: Sum of `order_items.price` for deduplicated orders where `order_status NOT IN ('canceled', 'unavailable')`. Freight is tracked separately.
- **Freight Value (`totalFreightValue`)**: Sum of `order_items.freight_value` for eligible orders.
- **Settled Payments (`totalPaymentValue`)**: Sum of `order_payments.payment_value` aggregated at payment grain for eligible orders (can differ slightly from `Item Sales + Freight` due to vouchers, rounding, or canceled splits).
- **Average Order Value (`aov`)**: `Item Sales / Eligible Orders` (orders with >=1 valid line item).
- **Repeat Purchase Rate**: Share of unique customers (`customer_unique_id`) with >=2 **delivered** orders.
- **Important Caveats**:
  - **No COGS / Net Profit**: The Olist schema lacks product costs, marketplace commissions, and ad spend; CommerceIQ never invents profit margins.
  - **Historical Spend vs. Predictive LTV**: Customer monetary metrics represent observed historical Item Sales, not forward-looking predictive LTV.
  - **Correlation ≠ Causation**: SLA delay vs. review score breakdowns report observed associations only.

---

## 9. Setup, Environment & Running Locally

### Prerequisites
- **Node.js `>= 22.18.0`** (uses native Node TypeScript type-stripping in `npm start` via `node server.ts`)
- **npm** (or Bun)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (`.env` is gitignored and never committed):
```bash
cp .env.example .env
```

| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Optional | — | Server-side Gemini API key for `POST /api/analyst`. If omitted, the analytics platform runs fully and `/api/analyst` returns HTTP `503` cleanly. |
| `PORT` | Optional | `3000` | Express server listening port. |
| `APP_URL` | Recommended (Prod) | `http://localhost:3000` | Public origin URL added to the `/api/*` CORS allowlist. |
| `ALLOWED_ORIGINS` | Optional | — | Comma-separated additional allowed origins for `/api/*`. |
| `NODE_ENV` | Prod Only | `development` | Set to `production` to serve `dist/` static files and enable `Strict-Transport-Security`. |

> **Security Rule**: Never prefix server secrets with `VITE_`. `GEMINI_API_KEY` is read strictly on the server in `server.ts` and is never exposed in client bundles.

### 3. Run Locally (Development Mode)
```bash
npm run dev
```
Starts Express + Vite middleware on `http://localhost:3000`.

### 4. Run Tests & Static Checks
```bash
# TypeScript type-check
npm run lint

# Full automated test suite (21 tests: analytics, CSV security, performance, API & AI resilience)
npm test

# Production client bundle build
npm run build
```
See [`TESTING.md`](./TESTING.md) for the complete breakdown of all 21 automated tests.

---

## 10. Production Build & Deployment (Render / Railway)

### Local Production Verification
```bash
npm install
npm run lint
npm run build
NODE_ENV=production npm start
```
Verify readiness:
```bash
curl -s http://localhost:3000/api/health
```
Expected response: `{"ok":true,"service":"commerceiq","environment":"production",...}`.

### Deploying to Render or Railway
A [`render.yaml`](./render.yaml) blueprint is included for Render, or configure either platform manually:

| Setting | Value |
| :--- | :--- |
| **Runtime / Node Version** | Node `>= 22.18.0` |
| **Build Command** | `npm install && npm run build` |
| **Start Command** | `npm start` (executes `node server.ts`) |
| **Health Check Path** | `/api/health` |
| **Environment Variables** | `NODE_ENV=production`, `GEMINI_API_KEY=<your_key>` (optional), `APP_URL=https://<your-app-domain>` |

### Deployment Troubleshooting
- **`503 Application build missing`**: Ensure `npm run build` executed during the build phase so `dist/index.html` exists before `NODE_ENV=production npm start` runs.
- **`SyntaxError` on `node server.ts` startup**: Confirm the host runtime uses Node `>= 22.18.0` (declared in `package.json` `"engines"`), which supports native TypeScript stripping.
- **`403 Origin not permitted` on `/api/analyst`**: Set `APP_URL` (or `ALLOWED_ORIGINS`) to match your deployed HTTPS domain.
- **`503 AI Analyst is unavailable`**: Set `GEMINI_API_KEY` in your hosting provider's secret/environment variables panel. All CSV analytics work without an API key.

---

## 11. Known Limitations

1. **Client-Memory Dataset Lifecycle**: Uploaded CSV datasets are parsed and analyzed inside browser memory rather than persisted to a backend database. Refreshing the browser resets the session back to **Synthetic Demo Mode** (use **Reports & Exports** or **Data Explorer** to download filtered results).
2. **Browser Upload Limits & Geolocation Compaction**: Non-geolocation CSV files are capped at **50 MB** per file (`MAX_CSV_FILE_BYTES`), and `olist_geolocation_dataset.csv` is capped at **85 MB** (`MAX_GEOLOCATION_FILE_BYTES`). Geolocation files exceeding 25,000 rows are automatically stream-compacted into ZIP-state centroids to preserve browser stability while keeping state coordinates intact.
3. **No Financial Cost / Profit Ledger**: Olist public tables omit COGS, payment processing fees, returns refunds, and shipping subsidies.
4. **No Server-Side User Accounts**: CommerceIQ is a single-tenant analytical workspace without authentication or persistent multi-user workspaces.

---

## 12. Olist Dataset Attribution & License Compliance

CommerceIQ does **not** redistribute raw Olist CSV files in this repository.

- **Dataset**: [Brazilian E-Commerce Public Dataset by Olist (Kaggle)](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce)
- **Dataset License**: **CC BY-NC-SA 4.0** (Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International)
- **Compliance Notice**: Users intending to analyze the official Olist dataset must download the CSV archive directly from Kaggle under Olist's CC BY-NC-SA 4.0 license terms (including attribution, non-commercial use restrictions unless separately licensed, and ShareAlike requirements), then load the files locally via CommerceIQ's **Upload CSV** wizard.

### Importing the Official Olist CSVs
1. Download and unzip the dataset from [Kaggle](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce).
2. Open CommerceIQ and click **Upload CSV** in the top navigation bar.
3. Select any or all of the 9 CSV files (`olist_orders_dataset.csv`, `olist_order_items_dataset.csv`, `olist_order_payments_dataset.csv`, `olist_order_reviews_dataset.csv`, `olist_customers_dataset.csv`, `olist_products_dataset.csv`, `olist_sellers_dataset.csv`, `olist_geolocation_dataset.csv`, `product_category_name_translation.csv`).
4. Review the automatic schema matches, data-type checks, and 10-row previews, then click **Apply Dataset**.

---

## Documentation Index

- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — System design, Mermaid architecture, memory/compaction lifecycle, and AI security guardrails.
- [`DATA_DICTIONARY.md`](./DATA_DICTIONARY.md) — Relational schema, primary/foreign keys, and join cardinality rules.
- [`KPI_DICTIONARY.md`](./KPI_DICTIONARY.md) — Formal definitions, formulas, exclusions, and null handling for all 14 KPIs.
- [`DATA_QUALITY.md`](./DATA_QUALITY.md) — Scoring methodology, anomaly detection, and source reconciliation rules.
- [`TESTING.md`](./TESTING.md) — Unified 21-test automated suite specifications and verified execution results.
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — Development workflow, analytical correctness standards, and PR checklist.
- [`CHANGELOG.md`](./CHANGELOG.md) — Version history and production hardening notes.

# System Architecture — CommerceIQ

CommerceIQ separates CSV ingestion, analytical computation, UI presentation, and server-side AI grounding into modular, auditable layers.

---

## 1. End-to-End Architecture

```mermaid
flowchart TB
  User["Analyst / Business User"]

  subgraph Client["Browser Application (React 19 + TypeScript + Tailwind CSS)"]
    Wizard["UploadWizardModal<br/>(csvParser.ts: Signature Detection, BOM/Header Validation, Geo Compaction)"]
    State["In-Memory Active Dataset<br/>(Synthetic Demo or Uploaded CSVs)"]
    Engine["Centralized Analytics Engine<br/>(analyticsEngine.ts + kpiDefinitions.ts)"]
    Views["12 Analytical & Governance Views<br/>(Overview, Revenue, Customer, Product, Seller, Delivery, Reviews, KPI Dict, Explorer, DQ, Reports, Settings)"]
    Drawer["AiAnalystDrawer<br/>(Sends Computed Summary JSON Only)"]

    Wizard --> State
    State --> Engine
    Engine --> Views
    Engine --> Drawer
  end

  subgraph Server["Express Server (server.ts — Node >=22.18.0)"]
    Guard["Security Middleware<br/>(Security Headers, Origin Check, 512KB JSON Limit, Rate Limiter)"]
    Health["GET /api/health"]
    Analyst["POST /api/analyst<br/>(Schema Validation, 25s Timeout, Sanitized Errors)"]
    Dist["Static SPA Serving (dist/)<br/>[NODE_ENV=production]"]

    Guard --> Health
    Guard --> Analyst
  end

  Gemini["Google Gemini API<br/>(gemini-4-hydrogen via @google/genai)"]

  User --> Wizard
  User --> Views
  Drawer -- "POST /api/analyst" --> Guard
  Analyst -- "process.env.GEMINI_API_KEY" --> Gemini
  Client -- "GET /" --> Dist
```

---

## 2. Directory Structure

```text
/
├── server.ts                          # Express server + /api/health + hardened /api/analyst Gemini proxy
├── render.yaml                        # Render Node.js deployment blueprint
├── tests/
│   └── runAllTests.ts                 # Unified 21-test suite (analytics, CSV security, perf, API, AI resilience)
├── src/
│   ├── App.tsx                        # Application shell, sidebar routing, top navigation & global state
│   ├── engine/
│   │   ├── types.ts                   # Canonical TypeScript interfaces for Olist tables & ComputedAnalytics
│   │   ├── csvParser.ts               # PapaParse ingestion, signature detection, validation & geo compaction
│   │   ├── demoData.ts                # Deterministic seeded synthetic Olist-schema generator
│   │   ├── analyticsEngine.ts         # Centralized grain-safe KPI, RFM, Cohort, DQ & AI summary engine
│   │   ├── kpiDefinitions.ts          # Structured KPI governance metadata (14 KPIs)
│   │   └── validationTests.ts         # 10 deterministic analytical & reconciliation validation tests
│   ├── views/
│   │   ├── OverviewView.tsx           # Executive KPIs & interactive cross-filtering charts
│   │   ├── RevenueView.tsx            # Item sales, freight, split-tender payments & installments
│   │   ├── CustomerIntelligenceView.tsx # RFM, retention curve, cohorts, New vs Returning, Pareto
│   │   ├── ProductAnalyticsView.tsx   # Category contribution, MoM growth, freight intensity & comparator
│   │   ├── SellerAnalyticsView.tsx    # Seller ranking, Pareto concentration & SLA/review performance
│   │   ├── DeliveryOperationsView.tsx # Actual vs estimated SLA, delay histogram & missing TS audit
│   │   ├── CustomerReviewsView.tsx    # Score distribution, trends, SLA correlation & lexicon indicators
│   │   ├── KpiDictionaryView.tsx      # Searchable KPI governance catalog
│   │   ├── DataExplorerView.tsx       # Raw table browser with deferred search & filtered CSV exporter
│   │   ├── DataQualityView.tsx        # DQ score, column missingness, reconciliation & anomaly table
│   │   ├── ReportsExportsView.tsx     # Filtered CSV bundle & print-friendly executive briefing
│   │   └── SettingsView.tsx           # Dataset switcher & automated validation test runner
│   ├── components/
│   │   ├── ChartCard.tsx              # Recharts wrapper with titled PNG export
│   │   ├── GlobalFilterBar.tsx        # Unified filter controls synced across all views
│   │   ├── KpiCard.tsx                # Metric card with tabular numerals & expandable formula tooltip
│   │   ├── UploadWizardModal.tsx      # Multi-file Olist CSV upload, validation & 10-row preview modal
│   │   └── AiAnalystDrawer.tsx        # Grounded Q&A drawer communicating with /api/analyst
│   └── utils/
│       └── formatters.ts              # BRL, integer, percentage, CSV & titled SVG→PNG export utilities
```

---

## 3. Independent-Grain Aggregation Architecture

A naive SQL/dataframe `LEFT JOIN` combining `orders`, `order_items`, `order_payments`, and `order_reviews` causes **row multiplication** whenever an order has multiple line items, split payments, or multiple surveys.

`computeAnalytics(dataset, filters)` resolves this structurally in four stages:
1. **Deduplication & Indexing**: Deduplicates `orders` (`order_id`), `order_items` (`order_id|order_item_id`), `order_payments` (`order_id|payment_sequential`), and `order_reviews` (`review_id|order_id`), while indexing `customers` (`customer_unique_id`), `products` (`category_translation`), `sellers`, and `geolocation` centroids.
2. **Global Filter Resolution**: Evaluates `GlobalFilters` (`dateStart`, `dateEnd`, `state`, `category`, `sellerId`, `orderStatus`, `paymentType`, `searchQuery`) cleanly so every view, chart, CSV export, and AI context summary reflects identical filtered order/item scopes.
3. **Grain-Isolated Aggregation**:
   - `order_items` price/freight and category/seller totals aggregate strictly at item grain for eligible (`order_status NOT IN ('canceled', 'unavailable')`) orders.
   - `order_payments` aggregate strictly at payment grain per eligible order.
   - `order_reviews` aggregate strictly at review-record grain.
   - `customer_unique_id` consolidates repeat purchases, deterministic midpoint-ranked RFM quintiles, and cohort retention matrices across `delivered` orders.
4. **Reconciliation Auditing**: Computes `DataQualityReport.reconciliation` alongside KPIs so raw source totals reconcile transparently to final reported figures.

---

## 4. Client-Memory Storage & Large-File Handling

- **Stateless Client Session Storage**: Raw uploaded CSV files remain entirely inside the user's browser memory and are never uploaded to or persisted on the backend server. Reloading the page resets the workspace cleanly to Synthetic Demo Mode.
- **CSV Upload Hardening (`csvParser.ts`)**:
  - Enforces `.csv` extension / MIME checks, rejects empty or header-only files, normalizes UTF-8 BOMs, and rejects duplicate or blank column headers before PapaParse header renaming can mask schema issues.
  - Enforces file size limits (**50 MB** for standard tables, **85 MB** for `olist_geolocation_dataset.csv`).
  - **Streaming Geolocation Compaction**: Official Olist geolocation exports exceed 1,000,000 rows (~61 MB), while CommerceIQ requires only state-level centroid coordinates. Files above 25,000 rows are streamed in chunks and compacted into `(geolocation_zip_code_prefix, geolocation_state)` mean centroids with sample counts (`compactGeolocationRows`), reducing memory footprint by ~50x without sacrificing state centroid accuracy.

---

## 5. Server-Side Security & AI Grounding (`server.ts`)

- **Strict Secret Isolation**: `GEMINI_API_KEY` is read strictly via `process.env.GEMINI_API_KEY` on the server and never bundled into Vite client assets.
- **HTTP & Transport Hardening**:
  - Disables `X-Powered-By`, sets `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, and `Strict-Transport-Security` (in production).
  - Enforces strict `/api/*` origin verification (`APP_URL`, `ALLOWED_ORIGINS`, same-host, or localhost), rejecting untrusted cross-origin requests with `403`.
  - Enforces `405 Method Not Allowed` on wrong HTTP methods and `404` JSON fallback for unknown `/api/*` paths.
- **Hardened `POST /api/analyst` Endpoint**:
  - Enforces `application/json` `Content-Type` (`415`), `512 KB` body limit (`413`), and clean `400` responses for malformed JSON (never leaking stack traces).
  - Enforces per-IP sliding-window rate limiting (`20 requests / 60s`) with `X-RateLimit-*` and `Retry-After` headers (`429`).
  - Validates `question <= 1,000` chars, `history <= 10` items, and `context <= 150 KB`.
  - Applies a `25s` `AbortController` timeout (`504`) and maps upstream SDK errors (`API_KEY_INVALID` → `403`, `RESOURCE_EXHAUSTED` → `429`, other → sanitized `502`).
  - Grounds `gemini-4-hydrogen` via system instructions requiring exact metrics, explicit `datasetSource` & `activeFilters` attribution, Item Sales vs. Freight vs. Payment distinction, and zero fabricated COGS/profit/predictive LTV.

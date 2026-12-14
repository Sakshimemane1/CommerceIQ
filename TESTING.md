# Testing & Analytical Validation Report — CommerceIQ

CommerceIQ ships with a unified **21-test automated suite** (`npm test` via `tests/runAllTests.ts`) covering grain-safe analytical reconciliation, segmentation & Pareto invariants, CSV ingestion & schema security, geolocation memory compaction, Express HTTP/CORS/rate-limit hardening, and upstream AI failure resilience. The 10 core analytical tests (`src/engine/validationTests.ts`) are also runnable directly inside the browser UI (**Settings → Analytical Validation & Reconciliation Suite**).

---

## 1. Automated Test Suite Coverage (`npm test`)

### A. Core Analytical & Reconciliation Suite (10 Tests)
| # | Test ID | Scope & Assertion |
| :--- | :--- | :--- |
| **1** | `one-to-many-join-multiplication` | Order with 3 items × 2 payments × 2 reviews verifies `Orders=1`, `Items=3`, `ItemSales=175.00`, `Freight=30.00`, `Payments=205.00`, `Reviews=2`, `AvgScore=4.00` without Cartesian multiplication. |
| **2** | `duplicate-order-ids` | Duplicate `order_id` row is deduplicated (`Raw=3`, `Deduplicated=2`, `Removed=1`) without double-counting orders or sales (`ItemSales=200.00`). |
| **3** | `duplicate-order-item-ids` | Duplicate composite `(order_id, order_item_id)` row is deduplicated (`RawItems=3 (220.00)`, `DedupItems=2 (130.00)`, `Removed=1`). |
| **4** | `missing-customer-identifiers` | Blank `customer_id`, orphan `customer_id`, and blank `customer_unique_id` are flagged cleanly (`OrphanOrdersToCustomers=2`, `Missing/OrphanIssues=4`) while preserving sales (`280.00`). |
| **5** | `invalid-and-impossible-timestamps` | Unparseable dates (`OrderInvalidDates=2`) and impossible chronological sequences (`OrderImpossibleSeq=3`, `ReviewImpossibleSeq=1`) are detected and surfaced. |
| **6** | `canceled-unavailable-exclusion` | `canceled` (`500.00`) and `unavailable` (`400.00`) orders are excluded from Item Sales (`300.00`) and AOV (`150.00`) while tracked in `ExcludedSales=900.00`. |
| **7** | `multiple-payment-records` | Split-tender order (2 vouchers + 1 credit card) sums payments independently (`200.00`: `voucher=60.00`, `card=140.00`) without inflating Item Sales (`180.00`). |
| **8** | `multiple-review-records` | Order with 3 review responses (`5`, `2`, `5`) averages accurately (`AvgScore=4.00`, `Reviews=3`) without duplicating order counts (`Orders=1`). |
| **9** | `filter-consistency-all-dimensions` | Exercises global filters (`state`, `category`, `dateStart/dateEnd`, `paymentType`, `orderStatus`) on the active dataset and verifies exact reconciliation with dimensional breakdowns. |
| **10** | `live-dataset-reconciliation` | Verifies `kpis.totalItemSales` equals `reconciliation.eligibleItemSalesTotal` and matches the exact sum of `categoryStats`, `regionalStats`, and `sellerStats`. |

### B. Engine Unit, CSV Security, Performance, API & AI Resilience (11 Tests)
| Category | Test | Assertion |
| :--- | :--- | :--- |
| **Analytics Unit** | RFM tie-handling & explicit reference date | Verifies explicit `referenceDate` (`2018-08-28`), `deliveredCustomers` isolation (`1,614`), and deterministic midpoint quintile scoring. |
| **Analytics Unit** | Seller & Customer Pareto bounds | Verifies Customer Top 20% and Seller Top 10 shares stay bounded within `[0, 100]` (`48.7%` / `27.9%`). |
| **Analytics Unit** | Search & `sellerId` filter consistency | Verifies seller/query filtering matches reconciled seller revenue (`slr_0008`, `12,357.71`). |
| **CSV Validation** | Schema auto-detection across renamed files | Detects `orders` and `category_translation` solely from column header signatures. |
| **CSV Validation** | Extension, empty, and size guardrails | Rejects non-`.csv` extensions, `0`-byte files, and non-geolocation CSVs exceeding `50 MB`. |
| **CSV Validation** | Duplicate headers, blank headers & UTF-8 BOM | Rejects duplicate headers (even before PapaParse renaming) and header-only CSVs; strips UTF-8 BOM cleanly. |
| **Performance** | Geolocation ZIP-state centroid compaction | Compacts `26,000` raw geolocation rows into `120` ZIP-state centroids cleanly. |
| **API & Security** | Health, security headers, 405, 404, origin guard | Verifies `GET /api/health` (`200`), `X-Content-Type-Options: nosniff`, `405` on wrong method, `404` on unknown `/api/*`, and `403` on untrusted `Origin`. |
| **API & Security** | Input & payload limits | Verifies `415` on non-JSON, `400` on malformed JSON or oversized question (`>1,000` chars), and `413` on oversized analytical context (`>150 KB`). |
| **API & Security** | Per-IP rate limiting | Verifies `429` status and `Retry-After` header once window quota is exceeded. |
| **AI Resilience** | Upstream error & timeout sanitization | Verifies safe JSON errors for missing key (`503`), auth failure (`403`), quota (`429`), timeout (`504`), and internal upstream exception (`502` without stack/path leaks). |

---

## 2. How to Execute Checks Locally

```bash
# 1. TypeScript static validation
npm run lint

# 2. Full 21-test automated suite
npm test

# 3. Production Vite client build
npm run build
```

---

## 3. Observed Execution Results

Executed after final hardening edits:

- **TypeScript (`npm run lint`)**: Passed (`tsc --noEmit`, exit code `0`, `0` errors).
- **Production Build (`npm run build`)**: Passed (`vite build` succeeded cleanly).
- **Unified Test Suite (`npm test`)**: **`21/21` tests passed (`0 failed`, exit code `0`)**:
  - `Analytics & Reconciliation` (`10/10` passed):
    - `1. One-to-Many Join Multiplication Prevention` (`Orders=1, Items=3, ItemSales=175.00, Freight=30.00, Payments=205.00, Reviews=2, AvgScore=4.00`)
    - `2. Duplicate order_id Deduplication & Reconciliation` (`Raw=3, Deduplicated=2, Removed=1, ItemSales=200.00`)
    - `3. Duplicate (order_id, order_item_id) Composite Key Deduplication` (`RawItems=3 (220.00), DedupItems=2 (130.00), Removed=1`)
    - `4. Missing Customer Identifiers & Orphan Customer FK Flagging` (`OrphanOrdersToCustomers=2, Missing/OrphanIssues=4, TotalSales=280.00`)
    - `5. Invalid Timestamps & Impossible Chronological Sequences` (`OrderInvalidDates=2, OrderImpossibleSeq=3, ReviewImpossibleSeq=1`)
    - `6. Canceled & Unavailable Orders Excluded From Sales & AOV` (`Total=4, Eligible=2, ExcludedSales=900.00, ItemSales=300.00, AOV=150.00`)
    - `7. Multi-Payment Split-Tender Orders Aggregate Without Inflating Sales` (`ItemSales=180.00, Payments=200.00 (voucher=60.00, card=140.00), MaxPayPerOrder=3`)
    - `8. Multiple Reviews Per Order Average Cleanly Without Duplicating Orders` (`Orders=1, ItemSales=220.00, Reviews=3, AvgScore=4.00, MaxReviewsPerOrder=3`)
    - `9. Global Filters (SP, small_appliances, 2017-01, credit_card, delivered) Reconcile` (`State=159370.23, Cat=56328.33, Month=6408.03, Delivered=2317`)
    - `10. Loaded Dataset Reconciles Across Source Tables, Categories, States & Sellers` (`KPI=403734.52, CatSum=403734.52, StateSum=403734.52, SellerSum=403734.52`)
  - `Analytics Unit Tests` (`3/3` passed): RFM reference date & tie-handling, Pareto bounds, and seller/search filter propagation.
  - `CSV Upload Validation` (`3/3` passed): Schema detection across renamed files, rejection of invalid extensions/0-byte/>50MB files, and rejection of duplicate/blank/header-only CSVs + UTF-8 BOM parsing.
  - `Performance & Memory` (`1/1` passed): Compacted `26,000` geolocation rows into `120` ZIP-state centroids.
  - `API & Security` (`3/3` passed): Health probe, security headers, `405`/`404`/`403` origin guard, `415`/`400`/`413` input validation, and `429` rate limit with `Retry-After`.
  - `AI Service Resilience` (`1/1` passed): Verified safe `503`, `403`, `429`, `504`, and sanitized `502` responses.
- **Production Server Smoke Check (`NODE_ENV=production node server.ts`)**: Verified `GET /api/health` returned HTTP `200` (`environment: "production"`, `ok: true`) and `GET /` served the built `dist/index.html` (`200`).
- **Secret & Bundle Scan**: Confirmed zero hardcoded credentials, zero `GEMINI_API_KEY` references in `dist/`, and zero raw `.csv` datasets in the workspace.

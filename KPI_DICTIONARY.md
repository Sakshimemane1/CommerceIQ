# KPI Dictionary — CommerceIQ Analytical Definitions

Every KPI in CommerceIQ is computed by a single centralized engine (`src/engine/analyticsEngine.ts`) and documented in the interactive **KPI Dictionary** view (`src/engine/kpiDefinitions.ts`).

---

## 1. Commercial Metrics

### Total Orders & Eligible Orders
- **Business Definition**: `Total Orders` measures distinct customer orders matching active filters. `Eligible Orders` isolates active commercial orders by excluding `canceled` and `unavailable` statuses.
- **Exact Formula**:
  - `Total Orders = COUNT(DISTINCT orders.order_id)`
  - `Eligible Orders = COUNT(DISTINCT order_id WHERE order_status NOT IN ('canceled', 'unavailable'))`
- **Source Tables & Columns**: `olist_orders_dataset.csv` (`order_id`, `order_status`, `order_purchase_timestamp`)
- **Inclusion / Exclusion Rules**: Duplicate `order_id`s are deduplicated on first occurrence. Canceled and unavailable orders are retained in `Total Orders` and status breakdowns, but excluded from Item Sales, Freight Value, and AOV unless explicitly selected via the status filter.
- **Null Handling**: Rows with blank `order_id` are excluded and flagged in Data Quality. Orders missing `order_purchase_timestamp` are excluded when a date-range filter is active.
- **Known Limitations**: Does not distinguish between buyer-initiated cancellations and seller stock-out unavailability beyond the raw `order_status` label.

### Total Item Sales (Gross Merchandise Value — Item Price)
- **Business Definition**: Gross item price billed across all sold line items in eligible orders, excluding shipping/freight fees. Never represents net revenue or profit.
- **Exact Formula**: `Total Item Sales = SUM(deduplicated order_items.price WHERE order is eligible)`
- **Source Tables & Columns**: `olist_order_items_dataset.csv` (`order_id`, `order_item_id`, `price`); `olist_orders_dataset.csv` (`order_status`)
- **Inclusion / Exclusion Rules**: Excludes `canceled`/`unavailable` orders, orphan `order_items` whose `order_id` is absent from `orders`, and duplicate `(order_id, order_item_id)` keys. Aggregated at item grain before linking payments or reviews.
- **Null Handling**: Non-numeric, blank, or negative `price` values are excluded from summation (treated as `0`) and flagged as `Invalid Numeric Value`.
- **Known Limitations**: Olist does not provide product COGS, marketplace commissions, discounts, or marketing/operating expenses; net revenue and profit margins cannot be computed.

### Total Freight Value
- **Business Definition**: Total shipping charge allocated across order line items in eligible orders.
- **Exact Formula**: `Total Freight Value = SUM(deduplicated order_items.freight_value WHERE order is eligible)`
- **Source Tables & Columns**: `olist_order_items_dataset.csv` (`order_id`, `order_item_id`, `freight_value`)
- **Inclusion / Exclusion Rules**: Follows identical eligibility and deduplication rules as Total Item Sales. When filtering by Category or Seller, only matching line items are summed.
- **Null Handling**: Blank or negative `freight_value` entries are flagged in Data Quality and omitted from summation.
- **Known Limitations**: Reflects customer-facing shipping allocated per item rather than actual carrier invoice cost.

### Average Order Value (AOV)
- **Business Definition**: Average gross item value per eligible order in the selected scope.
- **Exact Formula**: `AOV = Total Item Sales / Eligible Orders`
- **Source Tables & Columns**: `olist_order_items_dataset.csv` (`price`); `olist_orders_dataset.csv` (`order_id`, `order_status`)
- **Inclusion / Exclusion Rules**: Denominator includes all eligible (`order_status NOT IN ('canceled', 'unavailable')`) distinct orders in the filtered scope. When Category or Seller filters are active, only orders containing at least one matching item are included.
- **Null Handling**: Returns `R$ 0.00` when `Eligible Orders = 0`. Freight is excluded from numerator to match Item Sales.
- **Known Limitations**: Excludes shipping fees and voucher adjustments (see Settled Payment Value for total checkout tender).

### Settled Payment Value
- **Business Definition**: Total checkout tender collected across payment records (typically approximates `Item Sales + Freight Value`).
- **Exact Formula**: `Settled Payment Value = SUM(deduplicated order_payments.payment_value WHERE order is eligible)`
- **Source Tables & Columns**: `olist_order_payments_dataset.csv` (`order_id`, `payment_sequential`, `payment_type`, `payment_value`)
- **Inclusion / Exclusion Rules**: Aggregated strictly at payment grain independently of `order_items` so multi-item orders never multiply payment rows, and split-payment orders never multiply item sales.
- **Null Handling**: Invalid or missing `payment_value` entries are flagged and treated as `0`.
- **Known Limitations**: When filtering by Category or Seller, order-level payments reflect the entire order basket if an order contains items from multiple categories/sellers.

---

## 2. Customer Intelligence Metrics

### Unique Customers
- **Business Definition**: Count of distinct individual shoppers identified by `customer_unique_id`.
- **Exact Formula**: `Unique Customers = COUNT(DISTINCT customers.customer_unique_id)`
- **Source Tables & Columns**: `olist_customers_dataset.csv` (`customer_id`, `customer_unique_id`); `olist_orders_dataset.csv` (`customer_id`)
- **Inclusion / Exclusion Rules**: Uses `customer_unique_id` rather than order-level `customer_id` because Olist assigns a new `customer_id` per order.
- **Null Handling**: Missing `customer_id` or blank `customer_unique_id` falls back to `customer_id`/`order_id` for row continuity while flagging an `Orphan Foreign Key` or `Missing Required Value` in Data Quality.
- **Known Limitations**: Relies on Olist's anonymized `customer_unique_id` hash across the observed window.

### Repeat Customer Rate
- **Business Definition**: Share of customers with delivered orders who completed more than one distinct delivered order.
- **Exact Formula**: `Repeat Customer Rate = (COUNT(customer_unique_id WITH >1 distinct delivered order) / COUNT(customer_unique_id WITH >=1 distinct delivered order)) * 100`
- **Source Tables & Columns**: `olist_orders_dataset.csv` (`order_id`, `customer_id`, `order_status`); `olist_customers_dataset.csv` (`customer_unique_id`)
- **Inclusion / Exclusion Rules**: Only `order_status = 'delivered'` orders count toward repeat purchase behavior.
- **Null Handling**: Returns `0.0%` if delivered customer count is `0`.
- **Known Limitations**: Subject to right-censoring near the end of the dataset window.

### Average Observed Customer Spend (Historical)
- **Business Definition**: Cumulative historical gross item sales per unique delivered customer within the selected window. **Not a predictive Customer Lifetime Value (LTV) model.**
- **Exact Formula**: `Avg Observed Customer Spend = SUM(delivered order item sales) / COUNT(DISTINCT delivered customer_unique_id)`
- **Source Tables & Columns**: `olist_orders_dataset.csv`, `olist_order_items_dataset.csv`, `olist_customers_dataset.csv`
- **Inclusion / Exclusion Rules**: Restricted to `delivered` orders.
- **Null Handling**: Customers with 0 delivered orders are excluded; returns `R$ 0.00` when empty.
- **Known Limitations**: Strictly historical gross item spend; does not model future retention or gross margin.

### RFM Customer Segmentation
- **Business Definition**: Behavioral segmentation over delivered customers using Recency (days since last order), Frequency (distinct delivered orders), and Monetary (cumulative item sales).
- **Exact Formula**:
  - `Reference Date = MAX(delivered order_purchase_timestamp) + 1 day`
  - `R = Quintile(RecencyDays, inverted)` using midpoint percentile rank `(firstIdx + lastIdx) / (2 * (N - 1))`
  - `F = Discrete Tier (1 order → 1, 2 → 3, 3 → 4, 4+ → 5)`
  - `M = Quintile(Monetary)` using midpoint percentile rank
  - Deterministic segment rules (`Champions`, `Loyal Customers`, `New Customers`, `Potential Loyalists`, `At Risk`, `Hibernating`)
- **Source Tables & Columns**: `olist_orders_dataset.csv`, `olist_order_items_dataset.csv`, `olist_customers_dataset.csv`
- **Inclusion / Exclusion Rules**: Delivered orders with valid purchase timestamps.
- **Null Handling**: Orders lacking parseable purchase timestamps are excluded from RFM.
- **Known Limitations**: Because most Olist shoppers are single-order buyers, Frequency uses discrete tiers so repeat shoppers separate cleanly without tie collapse.

### Monthly Cohort Retention Rate
- **Business Definition**: Percentage of customers acquired in a `Cohort Month` (month of first delivered order) who complete a delivered order in subsequent months `M+1..M+11`.
- **Exact Formula**: `Retention(Cohort C, Offset k) = (Active unique customers from C in month C+k / Total unique customers in Cohort C) * 100`
- **Source Tables & Columns**: `olist_orders_dataset.csv` (`order_purchase_timestamp`, `order_status`); `olist_customers_dataset.csv`
- **Inclusion / Exclusion Rules**: Month offsets beyond the latest observed month in the active filter scope are marked `null` (`—`) rather than `0%`.
- **Null Handling**: Orders without parseable purchase timestamps are excluded.
- **Known Limitations**: Narrow date-range filters restrict the observable retention horizon.

---

## 3. Product, Seller, Logistics & Governance Metrics

### Freight-to-Item-Price Ratio
- **Business Definition**: Shipping cost burden relative to merchandise item price.
- **Exact Formula**: `Freight Ratio = (Total Freight Value / Total Item Sales) * 100`
- **Source Tables & Columns**: `olist_order_items_dataset.csv` (`price`, `freight_value`)
- **Inclusion / Exclusion Rules**: Eligible order items matching active filters.
- **Null Handling**: Returns `0.0%` when `Total Item Sales = 0`.
- **Known Limitations**: High ratios in low-price or heavy categories reflect marketplace shipping economics rather than carrier inefficiency alone.

### On-Time & Late Delivery Rate
- **Business Definition**: Fulfillment SLA accuracy comparing actual customer delivery timestamp against promised estimated delivery timestamp.
- **Exact Formula**:
  - `Late Delivery Rate = COUNT(delivered orders WHERE delivered_customer_date > estimated_delivery_date) / COUNT(delivered orders WITH BOTH timestamps) * 100`
  - `On-Time Delivery Rate = 100% - Late Delivery Rate`
- **Source Tables & Columns**: `olist_orders_dataset.csv` (`order_status`, `order_delivered_customer_date`, `order_estimated_delivery_date`)
- **Inclusion / Exclusion Rules**: Restricted strictly to `order_status = 'delivered'` with both timestamps parseable. Delivered orders missing timestamps are excluded from the denominator and surfaced explicitly.
- **Null Handling**: Missing or unparseable timestamps are excluded from SLA denominator and flagged in Data Quality.
- **Known Limitations**: `order_estimated_delivery_date` is typically midnight (`00:00:00`), whereas actual delivery carries time-of-day.

### Average Review Score
- **Business Definition**: Mean customer satisfaction rating on a `1–5` scale across submitted order reviews.
- **Exact Formula**: `Average Review Score = SUM(review_score) / COUNT(valid review records)`
- **Source Tables & Columns**: `olist_order_reviews_dataset.csv` (`review_id`, `order_id`, `review_score`)
- **Inclusion / Exclusion Rules**: Deduplicated on `(review_id, order_id)`. Aggregated independently of `order_items`.
- **Null Handling**: Scores outside `[1, 5]` or non-numeric values are excluded and flagged in Data Quality.
- **Known Limitations**: Optional written comments are sparse; lexicon theme counts are heuristic indicators rather than ground-truth NLP sentiment.

### Weighted Data Quality Score
- **Business Definition**: Composite governance index auditing completeness, uniqueness, validity, and foreign-key referential integrity across all loaded tables.
- **Exact Formula**: `Score = 0.30 * Completeness + 0.25 * Uniqueness + 0.25 * Validity + 0.20 * Referential Integrity`
- **Source Tables & Columns**: All 9 loaded Olist CSV tables
- **Inclusion / Exclusion Rules**: Flags anomalies without silently deleting source records from the Data Explorer.
- **Null Handling**: Structurally optional columns (e.g., review comments) remain included in raw cell completeness counts transparently.
- **Known Limitations**: Completeness sub-score reflects optional blank text/timestamp fields alongside required fields; interpret alongside Validity and Integrity sub-scores.

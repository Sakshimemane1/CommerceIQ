# Data Quality & Source Reconciliation Policy

CommerceIQ adheres to a **non-destructive audit philosophy**: source records containing anomalies are flagged, surfaced in the **Data Quality** view, and exportable as a CSV report—never silently discarded from the raw Data Explorer.

---

## 1. Weighted Data Quality Score Rubric

The composite `overallScore` (0–100) is calculated across four weighted dimensions:

| Dimension | Weight | Measurement Basis |
| :--- | :--- | :--- |
| **Completeness** | `30%` | Percentage of non-empty cells across all loaded table columns. |
| **Uniqueness** | `25%` | Penalty-adjusted uniqueness based on duplicate primary keys and exact duplicate rows relative to total rows checked. |
| **Validity** | `25%` | Share of date fields parseable (`invalidDates`), numeric fields finite & non-negative (`invalidNumbers`, scores in `1..5`), and chronological sequences valid (`impossibleSequences`). |
| **Referential Integrity** | `20%` | Share of foreign-key references matching parent primary keys across 7 relational links. |

---

## 2. Anomaly Checks Implemented

1. **Primary Key & Composite Key Uniqueness**:
   - `orders`: `order_id`
   - `order_items`: `(order_id, order_item_id)`
   - `order_payments`: `(order_id, payment_sequential)`
   - `order_reviews`: `(review_id, order_id)`
   - `customers`: `customer_id`
   - `products`: `product_id`
   - `sellers`: `seller_id`
   - `category_translation`: `product_category_name`

2. **Referential Integrity Checks (7 Links)**:
   - `orders.customer_id` → `customers.customer_id`
   - `order_items.order_id` → `orders.order_id`
   - `order_items.product_id` → `products.product_id`
   - `order_items.seller_id` → `sellers.seller_id`
   - `order_payments.order_id` → `orders.order_id`
   - `order_reviews.order_id` → `orders.order_id`
   - `products.product_category_name` → `category_translation.product_category_name` *(Warning level)*

3. **Timestamp & Chronological Sequence Validation**:
   - Parseability checks across `order_purchase_timestamp`, `order_approved_at`, `order_delivered_carrier_date`, `order_delivered_customer_date`, `order_estimated_delivery_date`, `shipping_limit_date`, `review_creation_date`, and `review_answer_timestamp`.
   - Impossible sequence checks:
     - `order_approved_at < order_purchase_timestamp`
     - `order_delivered_customer_date < order_purchase_timestamp`
     - `order_delivered_customer_date < order_delivered_carrier_date`
     - `review_answer_timestamp < review_creation_date`

4. **Numeric Bounds Validation**:
   - `order_items.price >= 0` and finite
   - `order_items.freight_value >= 0` and finite
   - `order_payments.payment_value >= 0` and finite
   - `order_reviews.review_score` within `[1, 5]`

5. **Column-Level Missingness Audit**:
   - Every table exposes per-column `missingCount`, `missingPct`, and detected type (`string`, `number`, `date`).

---

## 3. Before-and-After Source Reconciliation Pipeline

To ensure financial and volume metrics match underlying CSVs without hidden leakage, `DataQualityReport.reconciliation` bridges raw CSV totals to final KPI totals:

1. **Raw Source Order Items (`rawItemSalesTotal`)**: Sum of `price` across every row parsed from `olist_order_items_dataset.csv`.
2. **Minus Duplicate Composite Keys (`itemsDuplicateKeysRemoved`)**: Deduplicates `(order_id, order_item_id)` → yields `deduplicatedItemSalesTotal`.
3. **Minus Orphan Items (`orphanItemSalesExcluded`)**: Excludes items whose `order_id` does not exist in `orders`.
4. **Minus Canceled & Unavailable Orders (`canceledOrUnavailableItemSalesExcluded`)**: Excludes items belonging to `canceled` or `unavailable` orders.
5. **Reconciled Eligible Item Sales (`eligibleItemSalesTotal`)**: Matches `kpis.totalItemSales` and the exact sums across `categoryStats`, `regionalStats`, and `sellerStats`.

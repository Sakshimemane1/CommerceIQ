export interface KpiDefinitionEntry {
  id: string;
  name: string;
  category: 'Commercial' | 'Customer' | 'Product & Seller' | 'Logistics' | 'Satisfaction' | 'Data Governance';
  businessDefinition: string;
  exactFormula: string;
  sourceTablesAndColumns: string;
  inclusionExclusionRules: string;
  nullHandling: string;
  knownLimitations: string;
}

export const KPI_DICTIONARY: KpiDefinitionEntry[] = [
  {
    id: 'total_orders',
    name: 'Total Orders & Eligible Orders',
    category: 'Commercial',
    businessDefinition:
      'Total Orders measures distinct customer orders matching active filters. Eligible Orders isolates active commercial orders by excluding canceled and unavailable records.',
    exactFormula:
      'Total Orders = COUNT(DISTINCT orders.order_id); Eligible Orders = COUNT(DISTINCT order_id WHERE order_status NOT IN ("canceled", "unavailable"))',
    sourceTablesAndColumns: 'olist_orders_dataset.csv (order_id, order_status, order_purchase_timestamp)',
    inclusionExclusionRules:
      'Duplicate order_ids are deduplicated on first occurrence. Canceled and unavailable orders are retained in Total Orders and status breakdowns, but excluded from Item Sales, Freight Value, and AOV unless the user explicitly filters for those statuses.',
    nullHandling:
      'Rows with blank order_id are excluded from order aggregation and flagged in Data Quality. Orders missing order_purchase_timestamp are excluded when a date-range filter is active.',
    knownLimitations:
      'Does not distinguish between buyer-initiated cancellations and seller stock-out unavailability beyond the raw order_status label.',
  },
  {
    id: 'total_item_sales',
    name: 'Total Item Sales (Gross Merchandise Value — Item Price)',
    category: 'Commercial',
    businessDefinition:
      'Gross item price billed across all sold line items in eligible orders, excluding shipping/freight fees. Never represents net revenue or profit.',
    exactFormula: 'Total Item Sales = SUM(deduplicated order_items.price WHERE order is eligible)',
    sourceTablesAndColumns:
      'olist_order_items_dataset.csv (order_id, order_item_id, price); olist_orders_dataset.csv (order_status)',
    inclusionExclusionRules:
      'Excludes canceled/unavailable orders, orphan order_items whose order_id is absent from orders, and duplicate (order_id, order_item_id) composite keys. Aggregated at item grain before linking payments or reviews.',
    nullHandling:
      'Non-numeric, blank, or negative price values are excluded from summation (treated as 0) and flagged as Invalid Numeric Values in Data Quality Center.',
    knownLimitations:
      'Olist does not provide product COGS, marketplace commissions, discounts, or marketing/operating expenses; therefore net revenue and profit margins cannot be computed.',
  },
  {
    id: 'total_freight_value',
    name: 'Total Freight Value',
    category: 'Commercial',
    businessDefinition:
      'Total shipping charge allocated across order line items in eligible orders.',
    exactFormula: 'Total Freight Value = SUM(deduplicated order_items.freight_value WHERE order is eligible)',
    sourceTablesAndColumns: 'olist_order_items_dataset.csv (order_id, order_item_id, freight_value)',
    inclusionExclusionRules:
      'Follows identical eligibility and deduplication rules as Total Item Sales. When filtering by Category or Seller, only matching line items are summed.',
    nullHandling:
      'Blank or negative freight_value entries are flagged in Data Quality and omitted from numeric summation.',
    knownLimitations:
      'Olist freight_value reflects customer-facing shipping allocated per item rather than actual carrier invoice cost.',
  },
  {
    id: 'average_order_value',
    name: 'Average Order Value (AOV)',
    category: 'Commercial',
    businessDefinition:
      'Average gross item value per eligible order in the selected scope.',
    exactFormula: 'AOV = Total Item Sales / Eligible Orders',
    sourceTablesAndColumns:
      'olist_order_items_dataset.csv (price); olist_orders_dataset.csv (order_id, order_status)',
    inclusionExclusionRules:
      'Denominator includes all eligible (non-canceled, non-unavailable) distinct orders in the filtered scope. When Category or Seller filters are active, only orders containing at least one matching item are included.',
    nullHandling:
      'Returns R$ 0.00 when Eligible Orders = 0. Freight is excluded from numerator to remain consistent with Item Sales.',
    knownLimitations:
      'Because AOV uses Item Sales rather than Payment Value, voucher discounts or shipping fees are not included in AOV (see Settled Payment Value for total checkout tender).',
  },
  {
    id: 'settled_payment_value',
    name: 'Settled Payment Value',
    category: 'Commercial',
    businessDefinition:
      'Total checkout tender collected across payment records (typically approximates Item Sales + Freight Value).',
    exactFormula:
      'Settled Payment Value = SUM(deduplicated order_payments.payment_value WHERE order is eligible)',
    sourceTablesAndColumns:
      'olist_order_payments_dataset.csv (order_id, payment_sequential, payment_type, payment_value)',
    inclusionExclusionRules:
      'Aggregated strictly at payment grain independently of order_items so multi-item orders never multiply payment rows, and split-payment orders (e.g., voucher + credit card) never multiply item sales.',
    nullHandling: 'Invalid or missing payment_value entries are flagged and treated as 0.',
    knownLimitations:
      'When filtering by a specific Product Category or Seller, order-level payments reflect the entire order basket if an order contains items from multiple categories/sellers.',
  },
  {
    id: 'unique_customers',
    name: 'Unique Customers',
    category: 'Customer',
    businessDefinition:
      'Count of distinct individual shoppers identified by customer_unique_id.',
    exactFormula: 'Unique Customers = COUNT(DISTINCT customers.customer_unique_id)',
    sourceTablesAndColumns:
      'olist_customers_dataset.csv (customer_id, customer_unique_id); olist_orders_dataset.csv (customer_id)',
    inclusionExclusionRules:
      'Uses customer_unique_id rather than order-level customer_id because Olist generates a fresh customer_id for every order.',
    nullHandling:
      'If an order references a missing customer_id or blank customer_unique_id, fallback falls back to customer_id/order_id for row continuity while flagging an Orphan Foreign Key in Data Quality.',
    knownLimitations:
      'Customer identity deduplication relies on Olist’s anonymized customer_unique_id hash across the observed window.',
  },
  {
    id: 'repeat_customer_rate',
    name: 'Repeat Customer Rate',
    category: 'Customer',
    businessDefinition:
      'Share of customers with delivered orders who completed more than one distinct delivered order.',
    exactFormula:
      'Repeat Customer Rate = (COUNT(customer_unique_id WITH >1 distinct delivered order) / COUNT(customer_unique_id WITH >=1 distinct delivered order)) * 100',
    sourceTablesAndColumns:
      'olist_orders_dataset.csv (order_id, customer_id, order_status); olist_customers_dataset.csv (customer_unique_id)',
    inclusionExclusionRules:
      'Only orders with order_status = "delivered" count toward repeat purchase behavior; canceled, unavailable, or in-transit orders are excluded.',
    nullHandling: 'Returns 0.0% if delivered customer count is 0.',
    knownLimitations:
      'Affected by right-censoring at the end of the dataset window (recent buyers have had less time to place a second order).',
  },
  {
    id: 'avg_observed_spend',
    name: 'Average Observed Customer Spend (Historical)',
    category: 'Customer',
    businessDefinition:
      'Cumulative historical gross item sales per unique delivered customer within the selected date window. Not a predictive Customer Lifetime Value (LTV) model.',
    exactFormula:
      'Avg Observed Customer Spend = SUM(delivered order item sales) / COUNT(DISTINCT delivered customer_unique_id)',
    sourceTablesAndColumns: 'olist_orders_dataset.csv; olist_order_items_dataset.csv; olist_customers_dataset.csv',
    inclusionExclusionRules: 'Restricted to delivered orders.',
    nullHandling: 'Customers with 0 delivered orders are excluded; returns R$ 0.00 when empty.',
    knownLimitations:
      'Does not extrapolate future churn, retention decay, or gross margin; strictly reflects observed historical item spend.',
  },
  {
    id: 'rfm_segmentation',
    name: 'RFM Customer Segmentation',
    category: 'Customer',
    businessDefinition:
      'Behavioral segmentation over delivered customers using Recency (days since last order), Frequency (distinct delivered orders), and Monetary (cumulative item sales).',
    exactFormula:
      'Reference Date = MAX(delivered order_purchase_timestamp) + 1 day; R = Quintile(Recency, inverted); F = Tier(1→1, 2→3, 3→4, 4+→5); M = Quintile(Monetary)',
    sourceTablesAndColumns: 'olist_orders_dataset.csv; olist_order_items_dataset.csv; olist_customers_dataset.csv',
    inclusionExclusionRules:
      'Delivered orders with valid purchase timestamps. Tie-handling in R and M uses midpoint percentile rank: (firstIndex + lastIndex) / (2 * (N - 1)).',
    nullHandling: 'Delivered orders lacking valid purchase timestamps are excluded from RFM.',
    knownLimitations:
      'Because most Olist shoppers are single-order buyers, Frequency uses discrete tiers rather than raw quintiles so repeat behavior separates cleanly.',
  },
  {
    id: 'cohort_retention',
    name: 'Monthly Cohort Retention Rate',
    category: 'Customer',
    businessDefinition:
      'Percentage of customers acquired in a given Cohort Month (first delivered order month) who complete a delivered order in subsequent months M+1..M+11.',
    exactFormula:
      'Retention(Cohort C, Offset k) = (Active unique customers from C in month C+k / Total unique customers in Cohort C) * 100',
    sourceTablesAndColumns: 'olist_orders_dataset.csv (order_purchase_timestamp, order_status); olist_customers_dataset.csv',
    inclusionExclusionRules:
      'Month offsets beyond the latest observed month in the active filter scope are marked as null ("—") rather than 0%.',
    nullHandling: 'Orders without parseable purchase timestamps are excluded from cohort assignment.',
    knownLimitations:
      'Applying narrow date-range filters restricts the cohort window and right-truncates observable retention offsets.',
  },
  {
    id: 'on_time_and_late_delivery',
    name: 'On-Time & Late Delivery Rate',
    category: 'Logistics',
    businessDefinition:
      'Measures fulfillment SLA accuracy by comparing actual customer delivery timestamp against promised estimated delivery date.',
    exactFormula:
      'Late Delivery Rate = COUNT(delivered orders WHERE delivered_customer_date > estimated_delivery_date) / COUNT(delivered orders with BOTH timestamps); On-Time Rate = 100% - Late Rate',
    sourceTablesAndColumns:
      'olist_orders_dataset.csv (order_status, order_delivered_customer_date, order_estimated_delivery_date)',
    inclusionExclusionRules:
      'Restricted strictly to order_status = "delivered" with both timestamps valid and parseable. Non-delivered orders and delivered orders missing delivery timestamps are tracked separately.',
    nullHandling:
      'Missing timestamps are excluded from the denominator and surfaced explicitly in Delivery Operations and Data Quality Center.',
    knownLimitations:
      'Olist’s order_estimated_delivery_date is often set at midnight (00:00:00), while actual delivery includes time-of-day.',
  },
  {
    id: 'avg_review_score',
    name: 'Average Review Score',
    category: 'Satisfaction',
    businessDefinition:
      'Mean customer satisfaction rating on a 1 to 5 scale across submitted order reviews.',
    exactFormula: 'Average Review Score = SUM(review_score) / COUNT(valid review records)',
    sourceTablesAndColumns: 'olist_order_reviews_dataset.csv (review_id, order_id, review_score)',
    inclusionExclusionRules:
      'Deduplicated on (review_id, order_id). Aggregated independently of order_items to avoid weighting multi-item orders more heavily.',
    nullHandling:
      'Scores outside [1, 5] or non-numeric values are excluded from the mean and flagged in Data Quality.',
    knownLimitations:
      'Optional text comments are sparse; lexicon keyword matching is a deterministic heuristic indicator and not ground-truth sentiment.',
  },
  {
    id: 'freight_ratio',
    name: 'Freight-to-Item-Price Ratio',
    category: 'Product & Seller',
    businessDefinition:
      'Measures shipping cost burden relative to merchandise item price.',
    exactFormula: 'Freight-to-Item-Price Ratio = (Total Freight Value / Total Item Sales) * 100',
    sourceTablesAndColumns: 'olist_order_items_dataset.csv (price, freight_value)',
    inclusionExclusionRules: 'Computed across eligible order items matching active filters.',
    nullHandling: 'Returns 0.0% when Total Item Sales = 0.',
    knownLimitations:
      'High ratios in low-price or heavy categories reflect marketplace shipping economics rather than carrier inefficiency alone.',
  },
  {
    id: 'data_quality_score',
    name: 'Weighted Data Quality Score',
    category: 'Data Governance',
    businessDefinition:
      'Composite governance index auditing completeness, uniqueness, format/sequence validity, and foreign-key referential integrity.',
    exactFormula:
      'Score = 0.30 * Completeness + 0.25 * Uniqueness + 0.25 * Validity + 0.20 * Referential Integrity',
    sourceTablesAndColumns: 'All 9 loaded Olist CSV tables',
    inclusionExclusionRules:
      'Flags anomalies without silently deleting source records from the Data Explorer.',
    nullHandling:
      'Optional fields such as review comments or non-delivered timestamps are included in raw cell completeness counts transparently.',
    knownLimitations:
      'Completeness penalizes structurally optional blank cells (e.g., empty review_comment_title), which should be interpreted alongside Validity and Integrity sub-scores.',
  },
];

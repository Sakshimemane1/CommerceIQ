# Data Dictionary — Olist Brazilian E-Commerce Schema

CommerceIQ ingests the 9 relational CSV tables defined in the [Olist Brazilian E-Commerce Public Dataset](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) (CC BY-NC-SA 4.0).

---

## Relational Grain & Join Cardinality Warnings

| Relationship | Cardinality | Risk if Joined Naively | CommerceIQ Mitigation |
| :--- | :--- | :--- | :--- |
| `orders` → `order_items` | **1 : N** | Joining `order_items` to `order_payments` or `order_reviews` multiplies item prices and freight values. | Items are aggregated strictly at `(order_id, order_item_id)` grain before combining with order-level summaries. |
| `orders` → `order_payments` | **1 : N** | Split tenders (e.g., voucher + credit card) duplicate order rows and inflate item sales if joined directly to `order_items`. | Payments are summed independently at `(order_id, payment_sequential)` grain. |
| `orders` → `order_reviews` | **1 : N** | Multiple customer surveys for one order duplicate order counts and item sales. | Reviews are averaged strictly at `(review_id, order_id)` grain without joining line items. |
| `customers.customer_id` → `customer_unique_id` | **N : 1** | Olist generates a new `customer_id` per order; grouping by `customer_id` undercounts repeat purchases. | All buyer, RFM, frequency, and cohort calculations group by `customer_unique_id`. |

---

## Table Specifications

### 1. `olist_orders_dataset.csv` (`orders`)
- **Primary Key**: `order_id`
- **Foreign Keys**: `customer_id` → `customers.customer_id`

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `order_id` | string | Yes | Unique order identifier |
| `customer_id` | string | Yes | Order-level customer surrogate key |
| `order_status` | string | Yes | Lifecycle state (`delivered`, `shipped`, `invoiced`, `processing`, `created`, `approved`, `canceled`, `unavailable`) |
| `order_purchase_timestamp` | datetime | Yes | Timestamp when checkout was placed (primary trend/filter date) |
| `order_approved_at` | datetime | No | Payment approval timestamp |
| `order_delivered_carrier_date` | datetime | No | Carrier handoff timestamp |
| `order_delivered_customer_date` | datetime | No | Actual customer delivery timestamp (optional for non-delivered orders) |
| `order_estimated_delivery_date` | datetime | No | Estimated delivery date promised at checkout |

### 2. `olist_order_items_dataset.csv` (`order_items`)
- **Primary Key**: Composite `(order_id, order_item_id)`
- **Foreign Keys**: `order_id` → `orders.order_id`, `product_id` → `products.product_id`, `seller_id` → `sellers.seller_id`

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `order_id` | string | Yes | Order identifier |
| `order_item_id` | number | Yes | Sequential line-item number within order (`1, 2, ...`) |
| `product_id` | string | Yes | Product identifier |
| `seller_id` | string | Yes | Fulfilling seller identifier |
| `shipping_limit_date` | datetime | No | Seller dispatch deadline |
| `price` | number | Yes | Gross item price (BRL, excluding freight) |
| `freight_value` | number | Yes | Shipping fee allocated to line item (BRL) |

### 3. `olist_order_payments_dataset.csv` (`order_payments`)
- **Primary Key**: Composite `(order_id, payment_sequential)`
- **Foreign Keys**: `order_id` → `orders.order_id`

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `order_id` | string | Yes | Order identifier |
| `payment_sequential` | number | Yes | Sequence index for split-tender payments |
| `payment_type` | string | Yes | Payment instrument (`credit_card`, `boleto`, `voucher`, `debit_card`, `not_defined`) |
| `payment_installments` | number | Yes | Number of installments selected |
| `payment_value` | number | Yes | Settled tender amount (BRL) |

### 4. `olist_order_reviews_dataset.csv` (`order_reviews`)
- **Primary Key**: Composite `(review_id, order_id)`
- **Foreign Keys**: `order_id` → `orders.order_id`

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `review_id` | string | Yes | Survey response identifier |
| `order_id` | string | Yes | Order identifier |
| `review_score` | number | Yes | Customer rating (`1` to `5`) |
| `review_comment_title` | string | No | Optional comment title |
| `review_comment_message` | string | No | Optional customer review message |
| `review_creation_date` | datetime | No | Survey sent timestamp |
| `review_answer_timestamp` | datetime | No | Customer response timestamp |

### 5. `olist_customers_dataset.csv` (`customers`)
- **Primary Key**: `customer_id`
- **Analytical Person Key**: `customer_unique_id`

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `customer_id` | string | Yes | Order-scoped customer key |
| `customer_unique_id` | string | Yes | Persistent anonymized customer identifier |
| `customer_zip_code_prefix` | string | No | 5-digit Brazilian CEP prefix |
| `customer_city` | string | No | Customer city |
| `customer_state` | string | No | 2-letter Brazilian state code (UF) |

### 6. `olist_products_dataset.csv` (`products`)
- **Primary Key**: `product_id`
- **Foreign Keys**: `product_category_name` → `category_translation.product_category_name`

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `product_id` | string | Yes | Product SKU identifier |
| `product_category_name` | string | No | Portuguese category name |
| `product_name_length` | number | No | Title character count |
| `product_description_length` | number | No | Description character count |
| `product_photos_qty` | number | No | Number of listing photos |
| `product_weight_g` | number | No | Weight in grams |
| `product_length_cm`, `product_height_cm`, `product_width_cm` | number | No | Package dimensions (cm) |

### 7. `olist_sellers_dataset.csv` (`sellers`)
- **Primary Key**: `seller_id`

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `seller_id` | string | Yes | Marketplace seller identifier |
| `seller_zip_code_prefix` | string | No | 5-digit seller CEP prefix |
| `seller_city` | string | No | Seller city |
| `seller_state` | string | No | Seller 2-letter state code (UF) |

### 8. `olist_geolocation_dataset.csv` (`geolocation`)
- **Primary Key**: Non-unique zip prefix (`geolocation_zip_code_prefix` averaged to centroid coordinates)

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `geolocation_zip_code_prefix` | string | Yes | 5-digit CEP prefix |
| `geolocation_lat` | number | Yes | Latitude |
| `geolocation_lng` | number | Yes | Longitude |
| `geolocation_city` | string | No | City |
| `geolocation_state` | string | No | 2-letter state code (UF) |

### 9. `product_category_name_translation.csv` (`category_translation`)
- **Primary Key**: `product_category_name`

| Column | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `product_category_name` | string | Yes | Portuguese category slug |
| `product_category_name_english` | string | Yes | English category slug |

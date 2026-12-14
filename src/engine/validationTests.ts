import { computeAnalytics } from './analyticsEngine';
import { buildDatasetFromRawTables, buildTableMeta } from './csvParser';
import type { GlobalFilters, OlistDataset, OlistTableKey, TableMeta } from './types';

export interface ValidationTestResult {
  id: string;
  name: string;
  category: string;
  passed: boolean;
  expected: string;
  actual: string;
}

const EMPTY_FILTERS: GlobalFilters = {
  dateStart: '',
  dateEnd: '',
  state: '',
  category: '',
  sellerId: '',
  orderStatus: '',
  paymentType: '',
  searchQuery: '',
};

function buildTestDataset(
  rawTables: Partial<Record<OlistTableKey, Record<string, string>[]>>
): OlistDataset {
  const tableMeta: Partial<Record<OlistTableKey, TableMeta>> = {};
  (Object.keys(rawTables) as OlistTableKey[]).forEach((k) => {
    tableMeta[k] = buildTableMeta(k, `${k}.csv`, rawTables[k] ?? []);
  });
  return buildDatasetFromRawTables(rawTables, tableMeta, 'uploaded');
}

export function runAnalyticalValidationSuite(
  currentDataset: OlistDataset
): ValidationTestResult[] {
  const results: ValidationTestResult[] = [];

  // Test 1: One-to-Many Join Multiplication Prevention (Orders x Items x Payments x Reviews)
  {
    const ds = buildTestDataset({
      orders: [
        {
          order_id: 'o1',
          customer_id: 'c1',
          order_status: 'delivered',
          order_purchase_timestamp: '2018-01-10 10:00:00',
          order_approved_at: '2018-01-10 10:15:00',
          order_delivered_carrier_date: '2018-01-11 10:00:00',
          order_delivered_customer_date: '2018-01-15 10:00:00',
          order_estimated_delivery_date: '2018-01-20 00:00:00',
        },
      ],
      customers: [
        {
          customer_id: 'c1',
          customer_unique_id: 'u1',
          customer_zip_code_prefix: '01310',
          customer_city: 'sao paulo',
          customer_state: 'SP',
        },
      ],
      order_items: [
        {
          order_id: 'o1',
          order_item_id: '1',
          product_id: 'p1',
          seller_id: 's1',
          shipping_limit_date: '2018-01-14 00:00:00',
          price: '100.00',
          freight_value: '15.00',
        },
        {
          order_id: 'o1',
          order_item_id: '2',
          product_id: 'p2',
          seller_id: 's1',
          shipping_limit_date: '2018-01-14 00:00:00',
          price: '50.00',
          freight_value: '10.00',
        },
        {
          order_id: 'o1',
          order_item_id: '3',
          product_id: 'p3',
          seller_id: 's1',
          shipping_limit_date: '2018-01-14 00:00:00',
          price: '25.00',
          freight_value: '5.00',
        },
      ],
      order_payments: [
        {
          order_id: 'o1',
          payment_sequential: '1',
          payment_type: 'voucher',
          payment_installments: '1',
          payment_value: '55.00',
        },
        {
          order_id: 'o1',
          payment_sequential: '2',
          payment_type: 'credit_card',
          payment_installments: '3',
          payment_value: '150.00',
        },
      ],
      order_reviews: [
        {
          review_id: 'r1',
          order_id: 'o1',
          review_score: '5',
          review_comment_title: '',
          review_comment_message: '',
          review_creation_date: '2018-01-16 00:00:00',
          review_answer_timestamp: '2018-01-16 12:00:00',
        },
        {
          review_id: 'r2',
          order_id: 'o1',
          review_score: '3',
          review_comment_title: '',
          review_comment_message: '',
          review_creation_date: '2018-01-17 00:00:00',
          review_answer_timestamp: '2018-01-17 12:00:00',
        },
      ],
      products: [
        { product_id: 'p1', product_category_name: 'beleza_saude' },
        { product_id: 'p2', product_category_name: 'beleza_saude' },
        { product_id: 'p3', product_category_name: 'beleza_saude' },
      ],
      sellers: [
        {
          seller_id: 's1',
          seller_zip_code_prefix: '01310',
          seller_city: 'sao paulo',
          seller_state: 'SP',
        },
      ],
      category_translation: [
        {
          product_category_name: 'beleza_saude',
          product_category_name_english: 'health_beauty',
        },
      ],
    });

    const a = computeAnalytics(ds, EMPTY_FILTERS);
    results.push({
      id: 'one-to-many-join-multiplication',
      name: '1. One-to-Many Join Multiplication Prevention (3 Items × 2 Payments × 2 Reviews)',
      category: 'Join Integrity',
      passed:
        a.kpis.totalOrders === 1 &&
        a.kpis.totalItemsSold === 3 &&
        Math.abs(a.kpis.totalItemSales - 175) < 0.01 &&
        Math.abs(a.kpis.totalFreightValue - 30) < 0.01 &&
        Math.abs(a.kpis.totalPaymentValue - 205) < 0.01 &&
        Math.abs(a.kpis.averageOrderValue - 175) < 0.01 &&
        a.kpis.reviewCount === 2 &&
        Math.abs(a.kpis.averageReviewScore - 4) < 0.01,
      expected: 'Orders=1, Items=3, ItemSales=175.00, Freight=30.00, Payments=205.00, Reviews=2, AvgScore=4.00',
      actual: `Orders=${a.kpis.totalOrders}, Items=${a.kpis.totalItemsSold}, ItemSales=${a.kpis.totalItemSales.toFixed(2)}, Freight=${a.kpis.totalFreightValue.toFixed(2)}, Payments=${a.kpis.totalPaymentValue.toFixed(2)}, Reviews=${a.kpis.reviewCount}, AvgScore=${a.kpis.averageReviewScore.toFixed(2)}`,
    });
  }

  // Test 2: Duplicate order_id Handling & Reconciliation
  {
    const ds = buildTestDataset({
      orders: [
        {
          order_id: 'dup_ord',
          customer_id: 'c1',
          order_status: 'delivered',
          order_purchase_timestamp: '2018-02-01 10:00:00',
          order_approved_at: '2018-02-01 10:15:00',
          order_delivered_carrier_date: '2018-02-02 10:00:00',
          order_delivered_customer_date: '2018-02-05 10:00:00',
          order_estimated_delivery_date: '2018-02-10 10:00:00',
        },
        {
          order_id: 'dup_ord',
          customer_id: 'c1',
          order_status: 'delivered',
          order_purchase_timestamp: '2018-02-01 10:00:00',
          order_approved_at: '2018-02-01 10:15:00',
          order_delivered_carrier_date: '2018-02-02 10:00:00',
          order_delivered_customer_date: '2018-02-05 10:00:00',
          order_estimated_delivery_date: '2018-02-10 10:00:00',
        },
        {
          order_id: 'ok_ord',
          customer_id: 'c2',
          order_status: 'delivered',
          order_purchase_timestamp: '2018-02-02 10:00:00',
          order_approved_at: '2018-02-02 10:15:00',
          order_delivered_carrier_date: '2018-02-03 10:00:00',
          order_delivered_customer_date: '2018-02-06 10:00:00',
          order_estimated_delivery_date: '2018-02-12 10:00:00',
        },
      ],
      customers: [
        { customer_id: 'c1', customer_unique_id: 'u1', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
        { customer_id: 'c2', customer_unique_id: 'u2', customer_zip_code_prefix: '20040', customer_city: 'rj', customer_state: 'RJ' },
      ],
      order_items: [
        { order_id: 'dup_ord', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '80.00', freight_value: '12.00' },
        { order_id: 'ok_ord', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '120.00', freight_value: '18.00' },
      ],
    });
    const a = computeAnalytics(ds, EMPTY_FILTERS);
    const rec = a.dataQuality.reconciliation;
    results.push({
      id: 'duplicate-order-ids',
      name: '2. Duplicate order_id Deduplication & Reconciliation',
      category: 'Primary Key Integrity',
      passed:
        a.kpis.totalOrders === 2 &&
        rec.ordersRawCount === 3 &&
        rec.ordersDeduplicatedCount === 2 &&
        rec.ordersDuplicateKeysRemoved === 1 &&
        Math.abs(a.kpis.totalItemSales - 200) < 0.01,
      expected: 'Raw=3, Deduplicated=2, Removed=1, ItemSales=200.00',
      actual: `Raw=${rec.ordersRawCount}, Deduplicated=${rec.ordersDeduplicatedCount}, Removed=${rec.ordersDuplicateKeysRemoved}, ItemSales=${a.kpis.totalItemSales.toFixed(2)}`,
    });
  }

  // Test 3: Duplicate Composite Primary Key (order_id, order_item_id) Deduplication
  {
    const ds = buildTestDataset({
      orders: [
        {
          order_id: 'o1',
          customer_id: 'c1',
          order_status: 'delivered',
          order_purchase_timestamp: '2018-02-05 10:00:00',
          order_approved_at: '',
          order_delivered_carrier_date: '',
          order_delivered_customer_date: '2018-02-09 10:00:00',
          order_estimated_delivery_date: '2018-02-12 10:00:00',
        },
      ],
      customers: [
        { customer_id: 'c1', customer_unique_id: 'u1', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
      ],
      order_items: [
        { order_id: 'o1', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '90.00', freight_value: '10.00' },
        { order_id: 'o1', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '90.00', freight_value: '10.00' },
        { order_id: 'o1', order_item_id: '2', product_id: 'p2', seller_id: 's1', shipping_limit_date: '', price: '40.00', freight_value: '5.00' },
      ],
    });
    const a = computeAnalytics(ds, EMPTY_FILTERS);
    const rec = a.dataQuality.reconciliation;
    results.push({
      id: 'duplicate-order-item-ids',
      name: '3. Duplicate (order_id, order_item_id) Composite Key Deduplication',
      category: 'Primary Key Integrity',
      passed:
        rec.itemsRawCount === 3 &&
        rec.itemsDeduplicatedCount === 2 &&
        rec.itemsDuplicateKeysRemoved === 1 &&
        a.kpis.totalItemsSold === 2 &&
        Math.abs(a.kpis.totalItemSales - 130) < 0.01 &&
        Math.abs(rec.rawItemSalesTotal - 220) < 0.01 &&
        Math.abs(rec.deduplicatedItemSalesTotal - 130) < 0.01,
      expected: 'RawItems=3 (220.00), DedupItems=2 (130.00), Removed=1',
      actual: `RawItems=${rec.itemsRawCount} (${rec.rawItemSalesTotal.toFixed(2)}), DedupItems=${rec.itemsDeduplicatedCount} (${rec.deduplicatedItemSalesTotal.toFixed(2)}), Removed=${rec.itemsDuplicateKeysRemoved}`,
    });
  }

  // Test 4: Missing Customer Identifiers & Orphan Customer FK Handling
  {
    const ds = buildTestDataset({
      orders: [
        { order_id: 'o_valid', customer_id: 'c_valid', order_status: 'delivered', order_purchase_timestamp: '2018-03-01 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '2018-03-04 10:00:00', order_estimated_delivery_date: '2018-03-06 10:00:00' },
        { order_id: 'o_blank_cid', customer_id: '', order_status: 'delivered', order_purchase_timestamp: '2018-03-02 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '2018-03-05 10:00:00', order_estimated_delivery_date: '2018-03-07 10:00:00' },
        { order_id: 'o_orphan_cid', customer_id: 'c_missing_fk', order_status: 'delivered', order_purchase_timestamp: '2018-03-03 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '2018-03-06 10:00:00', order_estimated_delivery_date: '2018-03-08 10:00:00' },
        { order_id: 'o_blank_uid', customer_id: 'c_no_uid', order_status: 'delivered', order_purchase_timestamp: '2018-03-04 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '2018-03-07 10:00:00', order_estimated_delivery_date: '2018-03-09 10:00:00' },
      ],
      customers: [
        { customer_id: 'c_valid', customer_unique_id: 'u_valid', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
        { customer_id: 'c_no_uid', customer_unique_id: '', customer_zip_code_prefix: '20040', customer_city: 'rj', customer_state: 'RJ' },
      ],
      order_items: [
        { order_id: 'o_valid', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '100.00', freight_value: '10.00' },
        { order_id: 'o_blank_cid', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '50.00', freight_value: '5.00' },
        { order_id: 'o_orphan_cid', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '60.00', freight_value: '6.00' },
        { order_id: 'o_blank_uid', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '70.00', freight_value: '7.00' },
      ],
    });
    const a = computeAnalytics(ds, EMPTY_FILTERS);
    const ordToCustRef = a.dataQuality.referentialChecks.find(
      (r) => r.fromTable === 'orders' && r.toTable === 'customers'
    );
    const missingCustomerIssues = a.dataQuality.problematicRecords.filter(
      (p) => p.issueType === 'Missing Required Value' || p.issueType === 'Orphan Foreign Key'
    );
    results.push({
      id: 'missing-customer-identifiers',
      name: '4. Missing Customer Identifiers & Orphan Customer FK Flagging',
      category: 'Data Quality',
      passed:
        (ordToCustRef?.orphanCount ?? 0) === 2 &&
        missingCustomerIssues.length >= 3 &&
        a.kpis.uniqueCustomers >= 1 &&
        Math.abs(a.kpis.totalItemSales - 280) < 0.01,
      expected: 'OrphanOrdersToCustomers=2, Missing/OrphanIssues>=3, TotalSalesPreserved=280.00',
      actual: `OrphanOrdersToCustomers=${ordToCustRef?.orphanCount ?? 0}, Missing/OrphanIssues=${missingCustomerIssues.length}, TotalSales=${a.kpis.totalItemSales.toFixed(2)}`,
    });
  }

  // Test 5: Invalid Timestamps & Impossible Chronological Timestamp Sequences
  {
    const ds = buildTestDataset({
      orders: [
        {
          order_id: 'o_bad_dates',
          customer_id: 'c1',
          order_status: 'delivered',
          order_purchase_timestamp: 'not-a-timestamp',
          order_approved_at: 'bad-approved',
          order_delivered_carrier_date: '',
          order_delivered_customer_date: '',
          order_estimated_delivery_date: '2018-04-10 00:00:00',
        },
        {
          order_id: 'o_impossible_seq',
          customer_id: 'c1',
          order_status: 'delivered',
          order_purchase_timestamp: '2018-04-10 12:00:00',
          order_approved_at: '2018-04-09 12:00:00', // before purchase
          order_delivered_carrier_date: '2018-04-12 12:00:00',
          order_delivered_customer_date: '2018-04-08 12:00:00', // before purchase AND before carrier
          order_estimated_delivery_date: '2018-04-20 00:00:00',
        },
      ],
      customers: [
        { customer_id: 'c1', customer_unique_id: 'u1', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
      ],
      order_items: [
        { order_id: 'o_bad_dates', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '50.00', freight_value: '5.00' },
        { order_id: 'o_impossible_seq', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '75.00', freight_value: '8.00' },
      ],
      order_reviews: [
        {
          review_id: 'r_seq',
          order_id: 'o_impossible_seq',
          review_score: '4',
          review_comment_title: '',
          review_comment_message: '',
          review_creation_date: '2018-04-15 10:00:00',
          review_answer_timestamp: '2018-04-14 10:00:00', // answer precedes creation
        },
      ],
    });
    const a = computeAnalytics(ds, EMPTY_FILTERS);
    const ordStat = a.dataQuality.tableStats.find((t) => t.table === 'orders');
    const revStat = a.dataQuality.tableStats.find((t) => t.table === 'order_reviews');
    results.push({
      id: 'invalid-and-impossible-timestamps',
      name: '5. Invalid Timestamps & Impossible Chronological Sequences',
      category: 'Timestamp Integrity',
      passed:
        (ordStat?.invalidDates ?? 0) === 2 &&
        (ordStat?.impossibleSequences ?? 0) === 3 &&
        (revStat?.impossibleSequences ?? 0) === 1,
      expected: 'OrderInvalidDates=2, OrderImpossibleSeq=3, ReviewImpossibleSeq=1',
      actual: `OrderInvalidDates=${ordStat?.invalidDates ?? 0}, OrderImpossibleSeq=${ordStat?.impossibleSequences ?? 0}, ReviewImpossibleSeq=${revStat?.impossibleSequences ?? 0}`,
    });
  }

  // Test 6: Canceled & Unavailable Orders Exclusion
  {
    const ds = buildTestDataset({
      orders: [
        { order_id: 'o_deliv', customer_id: 'c1', order_status: 'delivered', order_purchase_timestamp: '2018-05-01 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '2018-05-04 10:00:00', order_estimated_delivery_date: '2018-05-08 10:00:00' },
        { order_id: 'o_ship', customer_id: 'c2', order_status: 'shipped', order_purchase_timestamp: '2018-05-02 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '', order_estimated_delivery_date: '2018-05-10 10:00:00' },
        { order_id: 'o_canc', customer_id: 'c3', order_status: 'canceled', order_purchase_timestamp: '2018-05-03 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '', order_estimated_delivery_date: '2018-05-11 10:00:00' },
        { order_id: 'o_unavail', customer_id: 'c4', order_status: 'unavailable', order_purchase_timestamp: '2018-05-04 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '', order_estimated_delivery_date: '2018-05-12 10:00:00' },
      ],
      customers: [
        { customer_id: 'c1', customer_unique_id: 'u1', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
        { customer_id: 'c2', customer_unique_id: 'u2', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
        { customer_id: 'c3', customer_unique_id: 'u3', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
        { customer_id: 'c4', customer_unique_id: 'u4', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
      ],
      order_items: [
        { order_id: 'o_deliv', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '100.00', freight_value: '10.00' },
        { order_id: 'o_ship', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '200.00', freight_value: '20.00' },
        { order_id: 'o_canc', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '500.00', freight_value: '50.00' },
        { order_id: 'o_unavail', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '400.00', freight_value: '40.00' },
      ],
    });
    const a = computeAnalytics(ds, EMPTY_FILTERS);
    results.push({
      id: 'canceled-unavailable-exclusion',
      name: '6. Canceled & Unavailable Orders Excluded From Sales & AOV',
      category: 'Business Rules',
      passed:
        a.kpis.totalOrders === 4 &&
        a.kpis.eligibleOrders === 2 &&
        a.kpis.canceledOrUnavailableOrders === 2 &&
        Math.abs(a.kpis.totalItemSales - 300) < 0.01 &&
        Math.abs(a.kpis.totalFreightValue - 30) < 0.01 &&
        Math.abs(a.kpis.averageOrderValue - 150) < 0.01 &&
        Math.abs(a.dataQuality.reconciliation.canceledOrUnavailableItemSalesExcluded - 900) < 0.01,
      expected: 'Total=4, Eligible=2, ExcludedSales=900.00, ItemSales=300.00, AOV=150.00',
      actual: `Total=${a.kpis.totalOrders}, Eligible=${a.kpis.eligibleOrders}, ExcludedSales=${a.dataQuality.reconciliation.canceledOrUnavailableItemSalesExcluded.toFixed(2)}, ItemSales=${a.kpis.totalItemSales.toFixed(2)}, AOV=${a.kpis.averageOrderValue.toFixed(2)}`,
    });
  }

  // Test 7: Multiple Payment Records Per Order (Split Tender)
  {
    const ds = buildTestDataset({
      orders: [
        { order_id: 'o_split', customer_id: 'c1', order_status: 'delivered', order_purchase_timestamp: '2018-06-01 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '2018-06-05 10:00:00', order_estimated_delivery_date: '2018-06-08 10:00:00' },
      ],
      customers: [
        { customer_id: 'c1', customer_unique_id: 'u1', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
      ],
      order_items: [
        { order_id: 'o_split', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '180.00', freight_value: '20.00' },
      ],
      order_payments: [
        { order_id: 'o_split', payment_sequential: '1', payment_type: 'voucher', payment_installments: '1', payment_value: '40.00' },
        { order_id: 'o_split', payment_sequential: '2', payment_type: 'voucher', payment_installments: '1', payment_value: '20.00' },
        { order_id: 'o_split', payment_sequential: '3', payment_type: 'credit_card', payment_installments: '4', payment_value: '140.00' },
      ],
    });
    const a = computeAnalytics(ds, EMPTY_FILTERS);
    const payRisk = a.dataQuality.joinMultiplicationRisks.find((r) =>
      r.relationship.includes('Order Payments')
    );
    const voucherRow = a.paymentMethods.find((m) => m.paymentType === 'voucher');
    const cardRow = a.paymentMethods.find((m) => m.paymentType === 'credit_card');
    results.push({
      id: 'multiple-payment-records',
      name: '7. Multi-Payment Split-Tender Orders Aggregate Without Inflating Sales',
      category: 'Payment Grain',
      passed:
        a.kpis.totalOrders === 1 &&
        Math.abs(a.kpis.totalItemSales - 180) < 0.01 &&
        Math.abs(a.kpis.totalPaymentValue - 200) < 0.01 &&
        Math.abs((voucherRow?.totalValue ?? 0) - 60) < 0.01 &&
        Math.abs((cardRow?.totalValue ?? 0) - 140) < 0.01 &&
        (payRisk?.maxPerOrder ?? 0) === 3,
      expected: 'ItemSales=180.00, Payments=200.00 (voucher=60.00, card=140.00), MaxPayPerOrder=3',
      actual: `ItemSales=${a.kpis.totalItemSales.toFixed(2)}, Payments=${a.kpis.totalPaymentValue.toFixed(2)} (voucher=${(voucherRow?.totalValue ?? 0).toFixed(2)}, card=${(cardRow?.totalValue ?? 0).toFixed(2)}), MaxPayPerOrder=${payRisk?.maxPerOrder ?? 0}`,
    });
  }

  // Test 8: Multiple Review Records Per Order
  {
    const ds = buildTestDataset({
      orders: [
        { order_id: 'o_rev', customer_id: 'c1', order_status: 'delivered', order_purchase_timestamp: '2018-07-01 10:00:00', order_approved_at: '', order_delivered_carrier_date: '', order_delivered_customer_date: '2018-07-04 10:00:00', order_estimated_delivery_date: '2018-07-10 10:00:00' },
      ],
      customers: [
        { customer_id: 'c1', customer_unique_id: 'u1', customer_zip_code_prefix: '01310', customer_city: 'sp', customer_state: 'SP' },
      ],
      order_items: [
        { order_id: 'o_rev', order_item_id: '1', product_id: 'p1', seller_id: 's1', shipping_limit_date: '', price: '220.00', freight_value: '25.00' },
      ],
      order_reviews: [
        { review_id: 'r1', order_id: 'o_rev', review_score: '5', review_comment_title: '', review_comment_message: '', review_creation_date: '2018-07-05 00:00:00', review_answer_timestamp: '' },
        { review_id: 'r2', order_id: 'o_rev', review_score: '2', review_comment_title: '', review_comment_message: '', review_creation_date: '2018-07-06 00:00:00', review_answer_timestamp: '' },
        { review_id: 'r3', order_id: 'o_rev', review_score: '5', review_comment_title: '', review_comment_message: '', review_creation_date: '2018-07-07 00:00:00', review_answer_timestamp: '' },
      ],
    });
    const a = computeAnalytics(ds, EMPTY_FILTERS);
    const revRisk = a.dataQuality.joinMultiplicationRisks.find((r) =>
      r.relationship.includes('Order Reviews')
    );
    results.push({
      id: 'multiple-review-records',
      name: '8. Multiple Reviews Per Order Average Cleanly Without Duplicating Orders',
      category: 'Review Grain',
      passed:
        a.kpis.totalOrders === 1 &&
        Math.abs(a.kpis.totalItemSales - 220) < 0.01 &&
        a.kpis.reviewCount === 3 &&
        Math.abs(a.kpis.averageReviewScore - 4) < 0.01 &&
        (revRisk?.maxPerOrder ?? 0) === 3,
      expected: 'Orders=1, ItemSales=220.00, Reviews=3, AvgScore=4.00, MaxReviewsPerOrder=3',
      actual: `Orders=${a.kpis.totalOrders}, ItemSales=${a.kpis.totalItemSales.toFixed(2)}, Reviews=${a.kpis.reviewCount}, AvgScore=${a.kpis.averageReviewScore.toFixed(2)}, MaxReviewsPerOrder=${revRisk?.maxPerOrder ?? 0}`,
    });
  }

  // Test 9: Global Filters (Date, State, Category, Payment Type, Order Status) Reconcile Consistently
  {
    const base = computeAnalytics(currentDataset, EMPTY_FILTERS);
    const topState = base.regionalStats[0]?.state ?? '';
    const topCat = base.categoryStats[0]?.category ?? '';
    const firstMonth = base.monthlyTrends[0]?.month ?? '';
    const topPayment = base.paymentMethods[0]?.paymentType ?? '';
    const deliveredStatusCount =
      base.ordersByStatus.find((s) => s.status === 'delivered')?.count ?? 0;

    const stateFiltered = topState
      ? computeAnalytics(currentDataset, { ...EMPTY_FILTERS, state: topState })
      : null;
    const catFiltered = topCat
      ? computeAnalytics(currentDataset, { ...EMPTY_FILTERS, category: topCat })
      : null;
    const monthFiltered = firstMonth
      ? computeAnalytics(currentDataset, {
          ...EMPTY_FILTERS,
          dateStart: `${firstMonth}-01`,
          dateEnd: `${firstMonth}-31`,
        })
      : null;
    const payFiltered = topPayment
      ? computeAnalytics(currentDataset, { ...EMPTY_FILTERS, paymentType: topPayment })
      : null;
    const statusFiltered =
      deliveredStatusCount > 0
        ? computeAnalytics(currentDataset, { ...EMPTY_FILTERS, orderStatus: 'delivered' })
        : null;

    const stateMatch =
      !stateFiltered ||
      Math.abs(stateFiltered.kpis.totalItemSales - (base.regionalStats[0]?.itemSales ?? 0)) < 1.0;
    const catMatch =
      !catFiltered ||
      Math.abs(catFiltered.kpis.totalItemSales - (base.categoryStats[0]?.itemSales ?? 0)) < 1.0;
    const monthMatch =
      !monthFiltered ||
      Math.abs(monthFiltered.kpis.totalItemSales - (base.monthlyTrends[0]?.itemSales ?? 0)) < 1.0;
    const payMatch =
      !payFiltered ||
      (payFiltered.kpis.totalOrders > 0 &&
        payFiltered.kpis.totalOrders <= base.kpis.totalOrders &&
        payFiltered.paymentMethods.some((p) => p.paymentType === topPayment));
    const statusMatch =
      !statusFiltered || statusFiltered.kpis.totalOrders === deliveredStatusCount;

    results.push({
      id: 'filter-consistency-all-dimensions',
      name: `9. Global Filters (${topState || 'State'}, ${topCat || 'Category'}, ${firstMonth || 'Month'}, ${topPayment || 'Pay'}, delivered) Reconcile`,
      category: 'Filter Consistency',
      passed: stateMatch && catMatch && monthMatch && payMatch && statusMatch,
      expected: `State=${(base.regionalStats[0]?.itemSales ?? 0).toFixed(2)}, Cat=${(base.categoryStats[0]?.itemSales ?? 0).toFixed(2)}, Month=${(base.monthlyTrends[0]?.itemSales ?? 0).toFixed(2)}, Delivered=${deliveredStatusCount}`,
      actual: `State=${(stateFiltered?.kpis.totalItemSales ?? 0).toFixed(2)}, Cat=${(catFiltered?.kpis.totalItemSales ?? 0).toFixed(2)}, Month=${(monthFiltered?.kpis.totalItemSales ?? 0).toFixed(2)}, Delivered=${statusFiltered?.kpis.totalOrders ?? 0}`,
    });
  }

  // Test 10: Live Dataset Cross-Dimensional & Source Table Reconciliation
  {
    const a = computeAnalytics(currentDataset, EMPTY_FILTERS);
    const rec = a.dataQuality.reconciliation;
    const sumCategorySales = a.categoryStats.reduce((s, c) => s + c.itemSales, 0);
    const sumRegionalSales = a.regionalStats.reduce((s, r) => s + r.itemSales, 0);
    const sumSellerSales = a.sellerStats.reduce((s, x) => s + x.itemSales, 0);

    const salesMatchesRec = Math.abs(a.kpis.totalItemSales - rec.eligibleItemSalesTotal) < 0.5;
    const dimsReconcile =
      Math.abs(sumCategorySales - a.kpis.totalItemSales) < 1.0 &&
      Math.abs(sumRegionalSales - a.kpis.totalItemSales) < 1.0 &&
      Math.abs(sumSellerSales - a.kpis.totalItemSales) < 1.0;

    results.push({
      id: 'live-dataset-reconciliation',
      name: '10. Loaded Dataset Reconciles Across Source Tables, Categories, States & Sellers',
      category: 'Source Reconciliation',
      passed: salesMatchesRec && dimsReconcile,
      expected: `ReconciledEligibleSales=${rec.eligibleItemSalesTotal.toFixed(2)}`,
      actual: `KPI=${a.kpis.totalItemSales.toFixed(2)}, CatSum=${sumCategorySales.toFixed(2)}, StateSum=${sumRegionalSales.toFixed(2)}, SellerSum=${sumSellerSales.toFixed(2)}`,
    });
  }

  return results;
}

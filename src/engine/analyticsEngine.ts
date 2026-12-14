import { OLIST_TABLE_SPECS } from './csvParser';
import type {
  ComputedAnalytics,
  CustomerRfmRecord,
  DataQualityReport,
  GlobalFilters,
  OlistDataset,
  OlistTableKey,
  OrderItemRow,
  OrderPaymentRow,
  OrderReviewRow,
  ProblematicRecord,
  RfmSegmentName,
} from './types';

function parseDateSafe(str: string): Date | null {
  if (!str) return null;
  const trimmed = str.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const d = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toMonthKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function toDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function monthDiff(fromMonth: string, toMonth: string): number {
  const [y1, m1] = fromMonth.split('-').map(Number);
  const [y2, m2] = toMonth.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

/**
 * Deterministic midpoint-rank quintile scoring (1..5).
 * Tied values receive the midpoint percentile of their tie block so equal values
 * always score identically regardless of input order.
 */
function quintileScore(sortedAsc: number[], val: number, invert = false): number {
  const n = sortedAsc.length;
  if (n <= 1) return 3;

  // Lower bound (first index >= val)
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedAsc[mid] < val) lo = mid + 1;
    else hi = mid;
  }
  const firstIdx = lo;

  // Upper bound (last index <= val)
  lo = 0;
  hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedAsc[mid] <= val) lo = mid + 1;
    else hi = mid;
  }
  const lastIdx = Math.max(firstIdx, lo - 1);

  const midIdx = (firstIdx + lastIdx) / 2;
  const pct = midIdx / Math.max(1, n - 1);
  const raw = Math.min(5, Math.max(1, Math.floor(pct * 5) + 1));
  return invert ? 6 - raw : raw;
}

function classifyRfmSegment(r: number, f: number, m: number): RfmSegmentName {
  if (r >= 4 && f >= 3 && m >= 4) return 'Champions';
  if (f >= 3 && r >= 2) return 'Loyal Customers';
  if (r >= 4 && f === 1 && m < 4) return 'New Customers';
  if (r >= 3 && (f >= 2 || m >= 3)) return 'Potential Loyalists';
  if (r <= 2 && (f >= 2 || m >= 4)) return 'At Risk';
  return 'Hibernating';
}

export function computeDataQualityReport(dataset: OlistDataset): DataQualityReport {
  const problematicRecords: ProblematicRecord[] = [];
  const pushProblem = (p: ProblematicRecord) => {
    if (problematicRecords.length < 200) {
      problematicRecords.push(p);
    }
  };

  const orderIdSet = new Set(dataset.orders.map((o) => o.order_id).filter(Boolean));
  const customerIdSet = new Set(dataset.customers.map((c) => c.customer_id).filter(Boolean));
  const productIdSet = new Set(dataset.products.map((p) => p.product_id).filter(Boolean));
  const sellerIdSet = new Set(dataset.sellers.map((s) => s.seller_id).filter(Boolean));
  const translationSet = new Set(
    dataset.category_translation.map((t) => t.product_category_name).filter(Boolean)
  );

  // Deduplication tracking for before/after reconciliation
  const seenOrderIds = new Set<string>();
  const eligibleOrderIdSet = new Set<string>();
  const canceledOrderIdSet = new Set<string>();
  let ordersDupKeys = 0;

  for (const o of dataset.orders) {
    if (!o.order_id) continue;
    if (seenOrderIds.has(o.order_id)) {
      ordersDupKeys++;
      continue;
    }
    seenOrderIds.add(o.order_id);
    if (o.order_status === 'canceled' || o.order_status === 'unavailable') {
      canceledOrderIdSet.add(o.order_id);
    } else {
      eligibleOrderIdSet.add(o.order_id);
    }
  }

  const seenItemKeys = new Set<string>();
  let itemsDupKeys = 0;
  let itemsOrphanOrderCount = 0;
  let rawItemSalesTotal = 0;
  let deduplicatedItemSalesTotal = 0;
  let orphanItemSalesExcluded = 0;
  let canceledOrUnavailableItemSalesExcluded = 0;
  let eligibleItemSalesTotal = 0;

  for (const item of dataset.order_items) {
    const price = Number.isFinite(item.price) && item.price >= 0 ? item.price : 0;
    rawItemSalesTotal += price;
    const pk = `${item.order_id}|${item.order_item_id}`;
    if (item.order_id && seenItemKeys.has(pk)) {
      itemsDupKeys++;
      continue;
    }
    if (item.order_id) seenItemKeys.add(pk);
    deduplicatedItemSalesTotal += price;

    if (!orderIdSet.has(item.order_id)) {
      itemsOrphanOrderCount++;
      orphanItemSalesExcluded += price;
    } else if (canceledOrderIdSet.has(item.order_id)) {
      canceledOrUnavailableItemSalesExcluded += price;
    } else if (eligibleOrderIdSet.has(item.order_id)) {
      eligibleItemSalesTotal += price;
    }
  }

  const seenPaymentKeys = new Set<string>();
  let paymentsDeduped = 0;
  for (const p of dataset.order_payments) {
    const pk = `${p.order_id}|${p.payment_sequential}`;
    if (p.order_id && seenPaymentKeys.has(pk)) continue;
    if (p.order_id) seenPaymentKeys.add(pk);
    paymentsDeduped++;
  }

  const seenReviewKeys = new Set<string>();
  let reviewsDeduped = 0;
  for (const r of dataset.order_reviews) {
    const pk = `${r.review_id}|${r.order_id}`;
    if (r.review_id && seenReviewKeys.has(pk)) continue;
    if (r.review_id) seenReviewKeys.add(pk);
    reviewsDeduped++;
  }

  // Table-level & column-level checks
  const tableStats: DataQualityReport['tableStats'] = [];
  const columnMissingStats: DataQualityReport['columnMissingStats'] = [];

  let totalCellsChecked = 0;
  let totalMissingCells = 0;
  let totalRowsChecked = 0;
  let totalDuplicateRows = 0;
  let totalDuplicateKeys = 0;
  let totalDateChecks = 0;
  let totalInvalidDates = 0;
  let totalImpossibleSequences = 0;
  let totalNumChecks = 0;
  let totalInvalidNumbers = 0;

  for (const spec of OLIST_TABLE_SPECS) {
    const meta = dataset.tableMeta[spec.key];
    const rows = dataset.rawTables[spec.key] ?? [];
    const rowCount = rows.length;
    const missingCells = meta
      ? meta.columns.reduce((acc, c) => acc + c.missingCount, 0)
      : 0;
    const colCount = meta?.columnCount ?? spec.requiredColumns.length;
    const totalTableCells = rowCount * colCount;
    const tableMissingPct =
      totalTableCells > 0 ? Number(((missingCells / totalTableCells) * 100).toFixed(2)) : 0;

    totalCellsChecked += totalTableCells;
    totalMissingCells += missingCells;
    totalRowsChecked += rowCount;
    totalDuplicateRows += meta?.duplicateRowCount ?? 0;
    totalDuplicateKeys += meta?.primaryKeyDuplicates ?? 0;

    if (meta) {
      for (const col of meta.columns) {
        columnMissingStats.push({
          table: spec.key,
          tableLabel: spec.label,
          column: col.name,
          detectedType: col.detectedType,
          rowCount,
          missingCount: col.missingCount,
          missingPct:
            col.missingPct ??
            (rowCount > 0 ? Number(((col.missingCount / rowCount) * 100).toFixed(2)) : 0),
        });
      }
    }

    let invalidDates = 0;
    let impossibleSequences = 0;
    let invalidNumbers = 0;

    if (spec.key === 'orders') {
      const seenPk = new Set<string>();
      for (const o of dataset.orders) {
        if (!o.order_id) {
          pushProblem({
            id: `ord-miss-${problematicRecords.length}`,
            table: 'orders',
            issueType: 'Missing Required Value',
            severity: 'High',
            recordKey: '(blank)',
            details: 'Order row is missing order_id.',
            rawSample: { ...o },
          });
        } else if (seenPk.has(o.order_id)) {
          pushProblem({
            id: `ord-dup-${o.order_id}-${problematicRecords.length}`,
            table: 'orders',
            issueType: 'Duplicate Primary Key',
            severity: 'High',
            recordKey: o.order_id,
            details: `Duplicate order_id "${o.order_id}" detected (deduplicated during aggregation).`,
            rawSample: { ...o },
          });
        } else {
          seenPk.add(o.order_id);
        }

        if (!o.customer_id) {
          pushProblem({
            id: `ord-miss-cust-${o.order_id || problematicRecords.length}`,
            table: 'orders',
            issueType: 'Missing Required Value',
            severity: 'High',
            recordKey: o.order_id || '(blank)',
            details: 'Order row is missing customer_id.',
            rawSample: { ...o },
          });
        }

        const pDate = o.order_purchase_timestamp ? parseDateSafe(o.order_purchase_timestamp) : null;
        const aDate = o.order_approved_at ? parseDateSafe(o.order_approved_at) : null;
        const cDate = o.order_delivered_carrier_date
          ? parseDateSafe(o.order_delivered_carrier_date)
          : null;
        const dDate = o.order_delivered_customer_date
          ? parseDateSafe(o.order_delivered_customer_date)
          : null;
        const eDate = o.order_estimated_delivery_date
          ? parseDateSafe(o.order_estimated_delivery_date)
          : null;

        const dateFields: Array<[string, string, Date | null]> = [
          ['order_purchase_timestamp', o.order_purchase_timestamp, pDate],
          ['order_approved_at', o.order_approved_at, aDate],
          ['order_delivered_carrier_date', o.order_delivered_carrier_date, cDate],
          ['order_delivered_customer_date', o.order_delivered_customer_date, dDate],
          ['order_estimated_delivery_date', o.order_estimated_delivery_date, eDate],
        ];

        for (const [col, rawVal, parsed] of dateFields) {
          if (rawVal) {
            totalDateChecks++;
            if (!parsed) {
              invalidDates++;
              totalInvalidDates++;
              pushProblem({
                id: `ord-date-${col}-${o.order_id}-${problematicRecords.length}`,
                table: 'orders',
                issueType: 'Invalid Timestamp',
                severity: 'High',
                recordKey: o.order_id,
                details: `Unparseable ${col} "${rawVal}".`,
                rawSample: { ...o },
              });
            }
          }
        }

        // Impossible chronological sequences
        if (pDate && aDate && aDate.getTime() < pDate.getTime()) {
          impossibleSequences++;
          totalImpossibleSequences++;
          pushProblem({
            id: `ord-seq-app-${o.order_id}-${problematicRecords.length}`,
            table: 'orders',
            issueType: 'Impossible Timestamp Sequence',
            severity: 'High',
            recordKey: o.order_id,
            details: `order_approved_at (${o.order_approved_at}) precedes order_purchase_timestamp (${o.order_purchase_timestamp}).`,
            rawSample: { ...o },
          });
        }
        if (pDate && dDate && dDate.getTime() < pDate.getTime()) {
          impossibleSequences++;
          totalImpossibleSequences++;
          pushProblem({
            id: `ord-seq-del-${o.order_id}-${problematicRecords.length}`,
            table: 'orders',
            issueType: 'Impossible Timestamp Sequence',
            severity: 'High',
            recordKey: o.order_id,
            details: `order_delivered_customer_date (${o.order_delivered_customer_date}) precedes order_purchase_timestamp (${o.order_purchase_timestamp}).`,
            rawSample: { ...o },
          });
        }
        if (cDate && dDate && dDate.getTime() < cDate.getTime()) {
          impossibleSequences++;
          totalImpossibleSequences++;
          pushProblem({
            id: `ord-seq-car-${o.order_id}-${problematicRecords.length}`,
            table: 'orders',
            issueType: 'Impossible Timestamp Sequence',
            severity: 'Medium',
            recordKey: o.order_id,
            details: `order_delivered_customer_date (${o.order_delivered_customer_date}) precedes order_delivered_carrier_date (${o.order_delivered_carrier_date}).`,
            rawSample: { ...o },
          });
        }

        if (o.order_status === 'delivered' && !o.order_delivered_customer_date) {
          pushProblem({
            id: `ord-miss-del-${o.order_id}`,
            table: 'orders',
            issueType: 'Missing Delivery Timestamp',
            severity: 'Medium',
            recordKey: o.order_id,
            details: 'Order marked "delivered" but order_delivered_customer_date is empty.',
            rawSample: { ...o },
          });
        }
      }
    }

    if (spec.key === 'order_items') {
      const seenItemPk = new Set<string>();
      for (const item of dataset.order_items) {
        const pk = `${item.order_id}|${item.order_item_id}`;
        if (item.order_id && seenItemPk.has(pk)) {
          pushProblem({
            id: `item-dup-${pk}-${problematicRecords.length}`,
            table: 'order_items',
            issueType: 'Duplicate Primary Key',
            severity: 'High',
            recordKey: `${item.order_id}#${item.order_item_id}`,
            details: `Duplicate composite primary key (${item.order_id}, ${item.order_item_id}) detected.`,
            rawSample: { ...item },
          });
        } else if (item.order_id) {
          seenItemPk.add(pk);
        }

        totalNumChecks += 2;
        if (!Number.isFinite(item.price) || item.price < 0) {
          invalidNumbers++;
          totalInvalidNumbers++;
          pushProblem({
            id: `item-num-${item.order_id}-${item.order_item_id}-${problematicRecords.length}`,
            table: 'order_items',
            issueType: 'Invalid Numeric Value',
            severity: 'High',
            recordKey: `${item.order_id}#${item.order_item_id}`,
            details: `Invalid or negative item price (${item.price}).`,
            rawSample: { ...item },
          });
        }
        if (!Number.isFinite(item.freight_value) || item.freight_value < 0) {
          invalidNumbers++;
          totalInvalidNumbers++;
          pushProblem({
            id: `item-frt-${item.order_id}-${item.order_item_id}-${problematicRecords.length}`,
            table: 'order_items',
            issueType: 'Invalid Numeric Value',
            severity: 'Medium',
            recordKey: `${item.order_id}#${item.order_item_id}`,
            details: `Invalid or negative freight_value (${item.freight_value}).`,
            rawSample: { ...item },
          });
        }
        if (item.shipping_limit_date) {
          totalDateChecks++;
          if (!parseDateSafe(item.shipping_limit_date)) {
            invalidDates++;
            totalInvalidDates++;
          }
        }
      }
    }

    if (spec.key === 'order_payments') {
      for (const p of dataset.order_payments) {
        totalNumChecks += 1;
        if (!Number.isFinite(p.payment_value) || p.payment_value < 0) {
          invalidNumbers++;
          totalInvalidNumbers++;
          pushProblem({
            id: `pay-num-${p.order_id}-${p.payment_sequential}-${problematicRecords.length}`,
            table: 'order_payments',
            issueType: 'Invalid Numeric Value',
            severity: 'Medium',
            recordKey: `${p.order_id}#${p.payment_sequential}`,
            details: `Invalid payment_value (${p.payment_value}).`,
            rawSample: { ...p },
          });
        }
      }
    }

    if (spec.key === 'order_reviews') {
      for (const r of dataset.order_reviews) {
        totalNumChecks += 1;
        if (!Number.isFinite(r.review_score) || r.review_score < 1 || r.review_score > 5) {
          invalidNumbers++;
          totalInvalidNumbers++;
          pushProblem({
            id: `rev-num-${r.review_id}-${problematicRecords.length}`,
            table: 'order_reviews',
            issueType: 'Invalid Numeric Value',
            severity: 'Medium',
            recordKey: r.review_id,
            details: `review_score outside 1–5 range (${r.review_score}).`,
            rawSample: { ...r },
          });
        }
        const cDate = r.review_creation_date ? parseDateSafe(r.review_creation_date) : null;
        const ansDate = r.review_answer_timestamp ? parseDateSafe(r.review_answer_timestamp) : null;
        if (r.review_creation_date) {
          totalDateChecks++;
          if (!cDate) {
            invalidDates++;
            totalInvalidDates++;
          }
        }
        if (r.review_answer_timestamp) {
          totalDateChecks++;
          if (!ansDate) {
            invalidDates++;
            totalInvalidDates++;
          }
        }
        if (cDate && ansDate && ansDate.getTime() < cDate.getTime()) {
          impossibleSequences++;
          totalImpossibleSequences++;
          pushProblem({
            id: `rev-seq-${r.review_id}-${problematicRecords.length}`,
            table: 'order_reviews',
            issueType: 'Impossible Timestamp Sequence',
            severity: 'Low',
            recordKey: r.review_id,
            details: `review_answer_timestamp (${r.review_answer_timestamp}) precedes review_creation_date (${r.review_creation_date}).`,
            rawSample: { ...r },
          });
        }
      }
    }

    if (spec.key === 'customers') {
      for (const c of dataset.customers) {
        if (!c.customer_unique_id) {
          pushProblem({
            id: `cust-miss-uniq-${c.customer_id || problematicRecords.length}`,
            table: 'customers',
            issueType: 'Missing Required Value',
            severity: 'High',
            recordKey: c.customer_id || '(blank)',
            details: 'Customer record is missing customer_unique_id.',
            rawSample: { ...c },
          });
        }
      }
    }

    tableStats.push({
      table: spec.key,
      label: spec.label,
      fileName: meta?.fileName ?? spec.expectedFileName,
      rows: rowCount,
      missingCells,
      missingPct: tableMissingPct,
      duplicateRows: meta?.duplicateRowCount ?? 0,
      duplicateKeys: meta?.primaryKeyDuplicates ?? 0,
      invalidDates,
      impossibleSequences,
      invalidNumbers,
    });
  }

  // Referential Integrity Checks
  const orphanOrdersCustomers = dataset.orders.filter(
    (o) => !o.customer_id || !customerIdSet.has(o.customer_id)
  );
  const orphanItemsOrders = dataset.order_items.filter(
    (i) => !i.order_id || !orderIdSet.has(i.order_id)
  );
  const orphanItemsProducts = dataset.order_items.filter(
    (i) => i.product_id && !productIdSet.has(i.product_id)
  );
  const orphanItemsSellers = dataset.order_items.filter(
    (i) => i.seller_id && !sellerIdSet.has(i.seller_id)
  );
  const orphanPaymentsOrders = dataset.order_payments.filter(
    (p) => !p.order_id || !orderIdSet.has(p.order_id)
  );
  const orphanReviewsOrders = dataset.order_reviews.filter(
    (r) => !r.order_id || !orderIdSet.has(r.order_id)
  );
  const missingTranslations = dataset.products.filter(
    (p) => p.product_category_name && !translationSet.has(p.product_category_name)
  );

  for (const r of orphanReviewsOrders.slice(0, 10)) {
    pushProblem({
      id: `orph-rev-${r.review_id}-${problematicRecords.length}`,
      table: 'order_reviews',
      issueType: 'Orphan Foreign Key',
      severity: 'High',
      recordKey: r.review_id,
      details: `Review references missing order_id "${r.order_id}".`,
      rawSample: { ...r },
    });
  }
  for (const o of orphanOrdersCustomers.slice(0, 10)) {
    pushProblem({
      id: `orph-ord-${o.order_id}-${problematicRecords.length}`,
      table: 'orders',
      issueType: 'Orphan Foreign Key',
      severity: 'High',
      recordKey: o.order_id,
      details: `Order references missing customer_id "${o.customer_id || '(blank)'}".`,
      rawSample: { ...o },
    });
  }
  for (const i of orphanItemsOrders.slice(0, 10)) {
    pushProblem({
      id: `orph-item-${i.order_id}-${i.order_item_id}-${problematicRecords.length}`,
      table: 'order_items',
      issueType: 'Orphan Foreign Key',
      severity: 'High',
      recordKey: `${i.order_id}#${i.order_item_id}`,
      details: `Order item references missing order_id "${i.order_id}".`,
      rawSample: { ...i },
    });
  }

  const referentialChecks: DataQualityReport['referentialChecks'] = [
    {
      name: 'Orders -> Customers (customer_id)',
      fromTable: 'orders',
      toTable: 'customers',
      checkedRows: dataset.orders.length,
      orphanCount: orphanOrdersCustomers.length,
      status: orphanOrdersCustomers.length === 0 ? 'Pass' : 'Issue',
    },
    {
      name: 'Order Items -> Orders (order_id)',
      fromTable: 'order_items',
      toTable: 'orders',
      checkedRows: dataset.order_items.length,
      orphanCount: orphanItemsOrders.length,
      status: orphanItemsOrders.length === 0 ? 'Pass' : 'Issue',
    },
    {
      name: 'Order Items -> Products (product_id)',
      fromTable: 'order_items',
      toTable: 'products',
      checkedRows: dataset.order_items.length,
      orphanCount: orphanItemsProducts.length,
      status: orphanItemsProducts.length === 0 ? 'Pass' : 'Issue',
    },
    {
      name: 'Order Items -> Sellers (seller_id)',
      fromTable: 'order_items',
      toTable: 'sellers',
      checkedRows: dataset.order_items.length,
      orphanCount: orphanItemsSellers.length,
      status: orphanItemsSellers.length === 0 ? 'Pass' : 'Issue',
    },
    {
      name: 'Order Payments -> Orders (order_id)',
      fromTable: 'order_payments',
      toTable: 'orders',
      checkedRows: dataset.order_payments.length,
      orphanCount: orphanPaymentsOrders.length,
      status: orphanPaymentsOrders.length === 0 ? 'Pass' : 'Issue',
    },
    {
      name: 'Order Reviews -> Orders (order_id)',
      fromTable: 'order_reviews',
      toTable: 'orders',
      checkedRows: dataset.order_reviews.length,
      orphanCount: orphanReviewsOrders.length,
      status: orphanReviewsOrders.length === 0 ? 'Pass' : 'Issue',
    },
    {
      name: 'Products -> Category Translation',
      fromTable: 'products',
      toTable: 'category_translation',
      checkedRows: dataset.products.length,
      orphanCount: missingTranslations.length,
      status: missingTranslations.length === 0 ? 'Pass' : 'Warning',
    },
  ];

  // Join Multiplication Risks
  const itemsPerOrder = new Map<string, number>();
  for (const item of dataset.order_items) {
    itemsPerOrder.set(item.order_id, (itemsPerOrder.get(item.order_id) ?? 0) + 1);
  }
  const paymentsPerOrder = new Map<string, number>();
  for (const pay of dataset.order_payments) {
    paymentsPerOrder.set(pay.order_id, (paymentsPerOrder.get(pay.order_id) ?? 0) + 1);
  }
  const reviewsPerOrder = new Map<string, number>();
  for (const rev of dataset.order_reviews) {
    reviewsPerOrder.set(rev.order_id, (reviewsPerOrder.get(rev.order_id) ?? 0) + 1);
  }

  const countMulti = (map: Map<string, number>) => {
    let multi = 0;
    let max = 0;
    for (const v of map.values()) {
      if (v > 1) multi++;
      if (v > max) max = v;
    }
    return { multi, max };
  };

  const itemRisk = countMulti(itemsPerOrder);
  const payRisk = countMulti(paymentsPerOrder);
  const revRisk = countMulti(reviewsPerOrder);

  const joinMultiplicationRisks: DataQualityReport['joinMultiplicationRisks'] = [
    {
      relationship: 'Orders (1) -> Order Items (N)',
      multiRecordOrders: itemRisk.multi,
      maxPerOrder: itemRisk.max,
      mitigation: 'Order items are pre-aggregated by order_id after composite PK deduplication.',
    },
    {
      relationship: 'Orders (1) -> Order Payments (N)',
      multiRecordOrders: payRisk.multi,
      maxPerOrder: payRisk.max,
      mitigation: 'Payments are aggregated independently from item prices to prevent split-payment inflation.',
    },
    {
      relationship: 'Orders (1) -> Order Reviews (N)',
      multiRecordOrders: revRisk.multi,
      maxPerOrder: revRisk.max,
      mitigation: 'Review scores are averaged at review-record grain without joining line items.',
    },
  ];

  const completenessScore =
    totalCellsChecked > 0
      ? Math.max(0, 100 - (totalMissingCells / totalCellsChecked) * 100)
      : 100;
  const uniquenessScore =
    totalRowsChecked > 0
      ? Math.max(0, 100 - ((totalDuplicateRows + totalDuplicateKeys * 2) / totalRowsChecked) * 100)
      : 100;
  const validityChecks = Math.max(1, totalDateChecks + totalNumChecks);
  const validityScore = Math.max(
    0,
    100 -
      ((totalInvalidDates + totalImpossibleSequences + totalInvalidNumbers) / validityChecks) * 100
  );
  const totalFkChecked = referentialChecks.reduce((s, r) => s + r.checkedRows, 0);
  const totalOrphans = referentialChecks.reduce((s, r) => s + r.orphanCount, 0);
  const integrityScore =
    totalFkChecked > 0 ? Math.max(0, 100 - (totalOrphans / totalFkChecked) * 100) : 100;

  const overallScore = Number(
    (
      0.3 * completenessScore +
      0.25 * uniquenessScore +
      0.25 * validityScore +
      0.2 * integrityScore
    ).toFixed(1)
  );

  return {
    overallScore,
    scoreBreakdown: {
      completenessScore: Number(completenessScore.toFixed(1)),
      uniquenessScore: Number(uniquenessScore.toFixed(1)),
      validityScore: Number(validityScore.toFixed(1)),
      integrityScore: Number(integrityScore.toFixed(1)),
      weights: '30% Completeness + 25% Uniqueness + 25% Validity + 20% Referential Integrity',
    },
    tableStats,
    columnMissingStats,
    referentialChecks,
    joinMultiplicationRisks,
    reconciliation: {
      ordersRawCount: dataset.orders.length,
      ordersDeduplicatedCount: seenOrderIds.size,
      ordersDuplicateKeysRemoved: ordersDupKeys,
      itemsRawCount: dataset.order_items.length,
      itemsDeduplicatedCount: seenItemKeys.size,
      itemsDuplicateKeysRemoved: itemsDupKeys,
      itemsOrphanOrderCount,
      rawItemSalesTotal: Number(rawItemSalesTotal.toFixed(2)),
      deduplicatedItemSalesTotal: Number(deduplicatedItemSalesTotal.toFixed(2)),
      orphanItemSalesExcluded: Number(orphanItemSalesExcluded.toFixed(2)),
      canceledOrUnavailableItemSalesExcluded: Number(
        canceledOrUnavailableItemSalesExcluded.toFixed(2)
      ),
      eligibleItemSalesTotal: Number(eligibleItemSalesTotal.toFixed(2)),
      paymentsRawCount: dataset.order_payments.length,
      paymentsDeduplicatedCount: paymentsDeduped,
      reviewsRawCount: dataset.order_reviews.length,
      reviewsDeduplicatedCount: reviewsDeduped,
    },
    problematicRecords,
  };
}

const POSITIVE_LEXICON = [
  'otimo',
  'excelente',
  'rapida',
  'fast',
  'great',
  'recomendo',
  'superou',
  'antes',
  'on time',
  'bom',
];
const NEGATIVE_LEXICON = [
  'atraso',
  'atrasou',
  'late',
  'demorou',
  'defeito',
  'amassada',
  'problema',
  'nao gostei',
  'broken',
];

export function computeAnalytics(
  dataset: OlistDataset,
  filters: GlobalFilters
): ComputedAnalytics {
  const dataQuality = computeDataQualityReport(dataset);

  // Dimension lookup maps (deduplicated by PK)
  const customerById = new Map<string, (typeof dataset.customers)[number]>();
  for (const c of dataset.customers) {
    if (c.customer_id && !customerById.has(c.customer_id)) {
      customerById.set(c.customer_id, c);
    }
  }
  const productById = new Map<string, (typeof dataset.products)[number]>();
  for (const p of dataset.products) {
    if (p.product_id && !productById.has(p.product_id)) {
      productById.set(p.product_id, p);
    }
  }
  const sellerById = new Map<string, (typeof dataset.sellers)[number]>();
  for (const s of dataset.sellers) {
    if (s.seller_id && !sellerById.has(s.seller_id)) {
      sellerById.set(s.seller_id, s);
    }
  }
  const translationMap = new Map(
    dataset.category_translation.map((t) => [t.product_category_name, t.product_category_name_english])
  );

  const getEnglishCategory = (ptName: string): string => {
    if (!ptName) return 'uncategorized';
    return translationMap.get(ptName) ?? ptName;
  };

  const stateCoords = new Map<string, { latSum: number; lngSum: number; count: number }>();
  for (const g of dataset.geolocation) {
    if (
      g.geolocation_state &&
      Number.isFinite(g.geolocation_lat) &&
      Number.isFinite(g.geolocation_lng)
    ) {
      const cur = stateCoords.get(g.geolocation_state) ?? { latSum: 0, lngSum: 0, count: 0 };
      cur.latSum += g.geolocation_lat;
      cur.lngSum += g.geolocation_lng;
      cur.count++;
      stateCoords.set(g.geolocation_state, cur);
    }
  }

  // Pre-aggregate payments, reviews, and items per order_id WITH composite PK deduplication
  const paymentsByOrder = new Map<string, OrderPaymentRow[]>();
  const seenPaymentKeys = new Set<string>();
  for (const p of dataset.order_payments) {
    if (!p.order_id) continue;
    const pk = `${p.order_id}|${p.payment_sequential}`;
    if (seenPaymentKeys.has(pk)) continue;
    seenPaymentKeys.add(pk);
    const list = paymentsByOrder.get(p.order_id);
    if (list) list.push(p);
    else paymentsByOrder.set(p.order_id, [p]);
  }

  const reviewsByOrder = new Map<string, OrderReviewRow[]>();
  const seenReviewKeys = new Set<string>();
  for (const r of dataset.order_reviews) {
    if (!r.order_id) continue;
    const pk = `${r.review_id}|${r.order_id}`;
    if (r.review_id && seenReviewKeys.has(pk)) continue;
    if (r.review_id) seenReviewKeys.add(pk);
    const list = reviewsByOrder.get(r.order_id);
    if (list) list.push(r);
    else reviewsByOrder.set(r.order_id, [r]);
  }

  const itemsByOrder = new Map<string, OrderItemRow[]>();
  const seenItemKeys = new Set<string>();
  for (const item of dataset.order_items) {
    if (!item.order_id) continue;
    const pk = `${item.order_id}|${item.order_item_id}`;
    if (seenItemKeys.has(pk)) continue;
    seenItemKeys.add(pk);
    const list = itemsByOrder.get(item.order_id);
    if (list) list.push(item);
    else itemsByOrder.set(item.order_id, [item]);
  }

  // Filter option domains + date bounds
  const stateSet = new Set<string>();
  const categorySet = new Set<string>();
  const statusSet = new Set<string>();
  const paymentTypeSet = new Set<string>();
  let minDate = '';
  let maxDate = '';

  for (const o of dataset.orders) {
    if (o.order_status) statusSet.add(o.order_status);
    const d = parseDateSafe(o.order_purchase_timestamp);
    if (d) {
      const dk = toDateKey(d);
      if (!minDate || dk < minDate) minDate = dk;
      if (!maxDate || dk > maxDate) maxDate = dk;
    }
  }
  for (const c of dataset.customers) {
    if (c.customer_state) stateSet.add(c.customer_state);
  }
  for (const p of dataset.products) {
    categorySet.add(getEnglishCategory(p.product_category_name));
  }
  for (const pay of dataset.order_payments) {
    if (pay.payment_type) paymentTypeSet.add(pay.payment_type);
  }

  const filterOptions = {
    states: Array.from(stateSet).sort(),
    categories: Array.from(categorySet).sort(),
    sellers: Array.from(sellerById.values())
      .map((s) => ({ id: s.seller_id, state: s.seller_state, city: s.seller_city }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    statuses: Array.from(statusSet).sort(),
    paymentTypes: Array.from(paymentTypeSet).sort(),
  };

  // Global Filtering at Order + Item grain
  const q = filters.searchQuery.trim().toLowerCase();
  const itemFilterActive = Boolean(filters.category || filters.sellerId);

  interface EnrichedOrder {
    order_id: string;
    order_status: string;
    purchaseDate: Date | null;
    deliveredDate: Date | null;
    estimatedDate: Date | null;
    monthKey: string;
    customerUniqueId: string;
    customerState: string;
    customerCity: string;
    matchingItems: OrderItemRow[];
    itemSales: number;
    freightValue: number;
    payments: OrderPaymentRow[];
    paymentTotal: number;
    reviews: OrderReviewRow[];
    isEligible: boolean;
    deliveryDays: number | null;
    estimatedDays: number | null;
    delayDays: number | null;
    isLate: boolean | null;
  }

  const filteredOrders: EnrichedOrder[] = [];
  const seenOrderIds = new Set<string>();

  for (const o of dataset.orders) {
    if (!o.order_id || seenOrderIds.has(o.order_id)) continue;
    seenOrderIds.add(o.order_id);

    const pDate = parseDateSafe(o.order_purchase_timestamp);
    const pDateKey = pDate ? toDateKey(pDate) : '';

    if (filters.dateStart && (!pDateKey || pDateKey < filters.dateStart)) continue;
    if (filters.dateEnd && (!pDateKey || pDateKey > filters.dateEnd)) continue;
    if (filters.orderStatus && o.order_status !== filters.orderStatus) continue;

    const cust = customerById.get(o.customer_id);
    const cState = cust?.customer_state || 'UNKNOWN';
    const cCity = cust?.customer_city || 'unknown';
    const cUnique = cust?.customer_unique_id || o.customer_id || o.order_id;

    if (filters.state && cState !== filters.state) continue;

    const payments = paymentsByOrder.get(o.order_id) ?? [];
    if (filters.paymentType && !payments.some((p) => p.payment_type === filters.paymentType)) {
      continue;
    }

    const rawItems = itemsByOrder.get(o.order_id) ?? [];
    const matchingItems = rawItems.filter((item) => {
      if (filters.category) {
        const prod = productById.get(item.product_id);
        const catEn = getEnglishCategory(prod?.product_category_name ?? '');
        if (catEn !== filters.category) return false;
      }
      if (filters.sellerId && item.seller_id !== filters.sellerId) return false;
      return true;
    });

    if (itemFilterActive && matchingItems.length === 0) continue;

    if (q) {
      const catNames = matchingItems
        .map((it) => getEnglishCategory(productById.get(it.product_id)?.product_category_name ?? ''))
        .join(' ')
        .toLowerCase();
      const sellerIds = matchingItems.map((it) => it.seller_id.toLowerCase()).join(' ');
      const haystack = `${o.order_id} ${cUnique} ${cCity} ${cState} ${catNames} ${sellerIds}`.toLowerCase();
      if (!haystack.includes(q)) continue;
    }

    const itemSales = matchingItems.reduce(
      (s, it) => s + (Number.isFinite(it.price) && it.price >= 0 ? it.price : 0),
      0
    );
    const freightValue = matchingItems.reduce(
      (s, it) => s + (Number.isFinite(it.freight_value) && it.freight_value >= 0 ? it.freight_value : 0),
      0
    );

    const matchingPayments = filters.paymentType
      ? payments.filter((p) => p.payment_type === filters.paymentType)
      : payments;
    const paymentTotal = matchingPayments.reduce(
      (s, p) => s + (Number.isFinite(p.payment_value) && p.payment_value >= 0 ? p.payment_value : 0),
      0
    );

    const reviews = reviewsByOrder.get(o.order_id) ?? [];
    const isCancelledOrUnavailable =
      o.order_status === 'canceled' || o.order_status === 'unavailable';
    const explicitCancelledFilter =
      filters.orderStatus === 'canceled' || filters.orderStatus === 'unavailable';
    const isEligible = explicitCancelledFilter ? true : !isCancelledOrUnavailable;

    const delDate = parseDateSafe(o.order_delivered_customer_date);
    const estDate = parseDateSafe(o.order_estimated_delivery_date);

    let deliveryDays: number | null = null;
    let estimatedDays: number | null = null;
    let delayDays: number | null = null;
    let isLate: boolean | null = null;

    if (o.order_status === 'delivered' && pDate && delDate && delDate.getTime() >= pDate.getTime()) {
      deliveryDays = (delDate.getTime() - pDate.getTime()) / 86400000;
    }
    if (o.order_status === 'delivered' && pDate && estDate) {
      estimatedDays = (estDate.getTime() - pDate.getTime()) / 86400000;
    }
    if (o.order_status === 'delivered' && delDate && estDate) {
      delayDays = (delDate.getTime() - estDate.getTime()) / 86400000;
      isLate = delDate.getTime() > estDate.getTime();
    }

    filteredOrders.push({
      order_id: o.order_id,
      order_status: o.order_status,
      purchaseDate: pDate,
      deliveredDate: delDate,
      estimatedDate: estDate,
      monthKey: pDate ? toMonthKey(pDate) : 'unknown',
      customerUniqueId: cUnique,
      customerState: cState,
      customerCity: cCity,
      matchingItems,
      itemSales,
      freightValue,
      payments: matchingPayments,
      paymentTotal,
      reviews,
      isEligible,
      deliveryDays,
      estimatedDays,
      delayDays,
      isLate,
    });
  }

  if (filteredOrders.length === 0) {
    return {
      datasetSource: dataset.source,
      isEmpty: true,
      dateBounds: { min: minDate, max: maxDate },
      filterOptions,
      kpis: {
        totalOrders: 0,
        eligibleOrders: 0,
        canceledOrUnavailableOrders: 0,
        totalItemSales: 0,
        totalFreightValue: 0,
        totalPaymentValue: 0,
        averageOrderValue: 0,
        uniqueCustomers: 0,
        deliveredCustomerCount: 0,
        repeatCustomerCount: 0,
        repeatCustomerRate: 0,
        averageReviewScore: 0,
        reviewCount: 0,
        onTimeDeliveryRate: 0,
        lateDeliveryRate: 0,
        deliveredWithBothTimestamps: 0,
        totalItemsSold: 0,
      },
      monthlyTrends: [],
      ordersByStatus: [],
      orderValueDistribution: [],
      paymentMethods: [],
      paymentInstallments: [],
      regionalStats: [],
      categoryStats: [],
      categoryMonthlyTrends: { topCategories: [], latestMonth: '', priorMonth: '', rows: [] },
      sellerStats: [],
      sellerConcentration: {
        totalSellers: 0,
        top5SharePct: 0,
        top10SharePct: 0,
        top20PctSellersSalesShare: 0,
      },
      customerIntelligence: {
        referenceDate: 'N/A',
        uniqueCustomers: 0,
        firstTimeCustomers: 0,
        repeatCustomers: 0,
        repeatPurchaseRate: 0,
        avgPurchaseFrequency: 0,
        avgObservedSpend: 0,
        newVsReturningComparison: [],
        concentration: { top1PctShare: 0, top5PctShare: 0, top10PctShare: 0, top20PctShare: 0 },
        frequencyDistribution: [],
        rfmSegments: [],
        topCustomers: [],
        cohorts: [],
        cohortRetentionCurve: [],
      },
      deliveryOperations: {
        avgDeliveryDays: null,
        avgEstimatedDays: null,
        avgDaysVsEstimate: null,
        lateDeliveryRate: 0,
        onTimeDeliveryRate: 0,
        lateOrderCount: 0,
        onTimeOrderCount: 0,
        deliveredTotal: 0,
        deliveredMissingTimestamps: 0,
        canceledOrUnavailableCount: 0,
        delayDistribution: [],
      },
      reviewAnalytics: {
        avgReviewScore: 0,
        totalReviews: 0,
        scoreDistribution: [5, 4, 3, 2, 1].map((s) => ({ score: s, count: 0, share: 0 })),
        sentimentGroups: [
          { group: 'Positive (4-5)', count: 0, share: 0 },
          { group: 'Neutral (3)', count: 0, share: 0 },
          { group: 'Negative (1-2)', count: 0, share: 0 },
        ],
        monthlyReviews: [],
        reviewByDeliveryStatus: [],
        reviewsWithComments: 0,
        commentThemes: [],
        sampleComments: [],
      },
      dataQuality,
      assumptionsAndExclusions: ['No orders match the active filter combination.'],
    };
  }

  // Executive KPIs
  let eligibleOrders = 0;
  let canceledOrUnavailableOrders = 0;
  let totalItemSales = 0;
  let totalFreightValue = 0;
  let totalPaymentValue = 0;
  let totalItemsSold = 0;

  const uniqueCustomersAll = new Set<string>();
  const deliveredOrdersPerCustomer = new Map<string, number>();
  const statusCounts = new Map<string, number>();

  let reviewScoreSum = 0;
  let reviewCount = 0;
  let deliveredTotal = 0;
  let deliveredMissingTimestamps = 0;
  let deliveredWithBothTimestamps = 0;
  let lateOrderCount = 0;
  let onTimeOrderCount = 0;

  for (const o of filteredOrders) {
    uniqueCustomersAll.add(o.customerUniqueId);
    statusCounts.set(o.order_status, (statusCounts.get(o.order_status) ?? 0) + 1);

    if (o.order_status === 'canceled' || o.order_status === 'unavailable') {
      canceledOrUnavailableOrders++;
    }
    if (o.isEligible) {
      eligibleOrders++;
      totalItemSales += o.itemSales;
      totalFreightValue += o.freightValue;
      totalPaymentValue += o.paymentTotal;
      totalItemsSold += o.matchingItems.length;
    }

    if (o.order_status === 'delivered') {
      deliveredTotal++;
      deliveredOrdersPerCustomer.set(
        o.customerUniqueId,
        (deliveredOrdersPerCustomer.get(o.customerUniqueId) ?? 0) + 1
      );
      if (o.isLate === null) {
        deliveredMissingTimestamps++;
      } else {
        deliveredWithBothTimestamps++;
        if (o.isLate) lateOrderCount++;
        else onTimeOrderCount++;
      }
    }

    for (const r of o.reviews) {
      if (Number.isFinite(r.review_score) && r.review_score >= 1 && r.review_score <= 5) {
        reviewScoreSum += r.review_score;
        reviewCount++;
      }
    }
  }

  let repeatCustomerCount = 0;
  for (const cnt of deliveredOrdersPerCustomer.values()) {
    if (cnt > 1) repeatCustomerCount++;
  }
  const deliveredCustomerCount = deliveredOrdersPerCustomer.size;
  const repeatCustomerRate =
    deliveredCustomerCount > 0 ? (repeatCustomerCount / deliveredCustomerCount) * 100 : 0;
  const averageOrderValue = eligibleOrders > 0 ? totalItemSales / eligibleOrders : 0;
  const averageReviewScore = reviewCount > 0 ? reviewScoreSum / reviewCount : 0;
  const lateDeliveryRate =
    deliveredWithBothTimestamps > 0 ? (lateOrderCount / deliveredWithBothTimestamps) * 100 : 0;
  const onTimeDeliveryRate =
    deliveredWithBothTimestamps > 0 ? (onTimeOrderCount / deliveredWithBothTimestamps) * 100 : 0;

  // Determine customer's first month among eligible orders for New vs Returning trend
  const customerFirstMonth = new Map<string, string>();
  const sortedOrdersChrono = [...filteredOrders]
    .filter((o) => o.isEligible && o.monthKey !== 'unknown')
    .sort((a, b) => (a.purchaseDate?.getTime() ?? 0) - (b.purchaseDate?.getTime() ?? 0));

  for (const o of sortedOrdersChrono) {
    if (!customerFirstMonth.has(o.customerUniqueId)) {
      customerFirstMonth.set(o.customerUniqueId, o.monthKey);
    }
  }

  // Monthly Trends
  const monthlyAcc = new Map<
    string,
    {
      orders: number;
      eligibleOrders: number;
      itemSales: number;
      freightValue: number;
      customers: Set<string>;
      newCustomers: Set<string>;
      returningCustomers: Set<string>;
      revSum: number;
      revCnt: number;
      onTime: number;
      delWithTs: number;
    }
  >();

  for (const o of filteredOrders) {
    if (o.monthKey === 'unknown') continue;
    const m = monthlyAcc.get(o.monthKey) ?? {
      orders: 0,
      eligibleOrders: 0,
      itemSales: 0,
      freightValue: 0,
      customers: new Set<string>(),
      newCustomers: new Set<string>(),
      returningCustomers: new Set<string>(),
      revSum: 0,
      revCnt: 0,
      onTime: 0,
      delWithTs: 0,
    };
    m.orders++;
    m.customers.add(o.customerUniqueId);
    if (o.isEligible) {
      m.eligibleOrders++;
      m.itemSales += o.itemSales;
      m.freightValue += o.freightValue;
    }
    const firstM = customerFirstMonth.get(o.customerUniqueId);
    if (firstM && firstM < o.monthKey) {
      m.returningCustomers.add(o.customerUniqueId);
    } else {
      m.newCustomers.add(o.customerUniqueId);
    }
    for (const r of o.reviews) {
      if (Number.isFinite(r.review_score) && r.review_score >= 1 && r.review_score <= 5) {
        m.revSum += r.review_score;
        m.revCnt++;
      }
    }
    if (o.isLate !== null) {
      m.delWithTs++;
      if (!o.isLate) m.onTime++;
    }
    monthlyAcc.set(o.monthKey, m);
  }

  const monthlyTrends = Array.from(monthlyAcc.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => ({
      month,
      orders: m.orders,
      eligibleOrders: m.eligibleOrders,
      itemSales: Number(m.itemSales.toFixed(2)),
      freightValue: Number(m.freightValue.toFixed(2)),
      aov: m.eligibleOrders > 0 ? Number((m.itemSales / m.eligibleOrders).toFixed(2)) : 0,
      uniqueCustomers: m.customers.size,
      newCustomers: m.newCustomers.size,
      returningCustomers: m.returningCustomers.size,
      repeatCustomers: m.returningCustomers.size,
      repeatRate:
        m.customers.size > 0
          ? Number(((m.returningCustomers.size / m.customers.size) * 100).toFixed(1))
          : 0,
      avgReviewScore: m.revCnt > 0 ? Number((m.revSum / m.revCnt).toFixed(2)) : null,
      onTimeRate: m.delWithTs > 0 ? Number(((m.onTime / m.delWithTs) * 100).toFixed(1)) : null,
    }));

  // Orders by Status
  const ordersByStatus = Array.from(statusCounts.entries())
    .map(([status, count]) => ({
      status,
      count,
      share: Number(((count / filteredOrders.length) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count);

  // Order-level Sales Distribution
  const valBuckets = [
    { label: 'R$ 0–50', min: 0, max: 50, count: 0 },
    { label: 'R$ 50–100', min: 50, max: 100, count: 0 },
    { label: 'R$ 100–200', min: 100, max: 200, count: 0 },
    { label: 'R$ 200–400', min: 200, max: 400, count: 0 },
    { label: 'R$ 400–800', min: 400, max: 800, count: 0 },
    { label: 'R$ 800+', min: 800, max: Infinity, count: 0 },
  ];
  for (const o of filteredOrders) {
    if (!o.isEligible) continue;
    const b = valBuckets.find((bk) => o.itemSales >= bk.min && o.itemSales < bk.max);
    if (b) b.count++;
  }
  const orderValueDistribution = valBuckets.map((b) => ({
    bucket: b.label,
    count: b.count,
    share: eligibleOrders > 0 ? Number(((b.count / eligibleOrders) * 100).toFixed(1)) : 0,
  }));

  // Payment Methods & Installments
  const payMethodAcc = new Map<string, { count: number; totalValue: number; instSum: number }>();
  const payInstAcc = new Map<number, { count: number; totalValue: number }>();

  for (const o of filteredOrders) {
    if (!o.isEligible) continue;
    for (const p of o.payments) {
      const pType = p.payment_type || 'unknown';
      const cur = payMethodAcc.get(pType) ?? { count: 0, totalValue: 0, instSum: 0 };
      cur.count++;
      cur.totalValue += Number.isFinite(p.payment_value) && p.payment_value >= 0 ? p.payment_value : 0;
      cur.instSum += Number.isFinite(p.payment_installments) ? p.payment_installments : 1;
      payMethodAcc.set(pType, cur);

      const inst = Math.min(12, Math.max(1, Math.round(p.payment_installments || 1)));
      const iCur = payInstAcc.get(inst) ?? { count: 0, totalValue: 0 };
      iCur.count++;
      iCur.totalValue += Number.isFinite(p.payment_value) && p.payment_value >= 0 ? p.payment_value : 0;
      payInstAcc.set(inst, iCur);
    }
  }

  const paymentMethods = Array.from(payMethodAcc.entries())
    .map(([paymentType, v]) => ({
      paymentType,
      count: v.count,
      totalValue: Number(v.totalValue.toFixed(2)),
      shareOfValue:
        totalPaymentValue > 0
          ? Number(((v.totalValue / totalPaymentValue) * 100).toFixed(1))
          : 0,
      avgInstallments: v.count > 0 ? Number((v.instSum / v.count).toFixed(1)) : 1,
    }))
    .sort((a, b) => b.totalValue - a.totalValue);

  const paymentInstallments = Array.from(payInstAcc.entries())
    .sort(([a], [b]) => a - b)
    .map(([inst, v]) => ({
      installments: inst === 12 ? '12x+' : `${inst}x`,
      count: v.count,
      totalValue: Number(v.totalValue.toFixed(2)),
      avgTicket: v.count > 0 ? Number((v.totalValue / v.count).toFixed(2)) : 0,
    }));

  // Regional Stats
  const stateAcc = new Map<
    string,
    {
      orders: number;
      customers: Set<string>;
      itemSales: number;
      freightValue: number;
      delDaysSum: number;
      delDaysCnt: number;
      onTime: number;
      delWithTs: number;
      revSum: number;
      revCnt: number;
    }
  >();

  for (const o of filteredOrders) {
    const s = stateAcc.get(o.customerState) ?? {
      orders: 0,
      customers: new Set<string>(),
      itemSales: 0,
      freightValue: 0,
      delDaysSum: 0,
      delDaysCnt: 0,
      onTime: 0,
      delWithTs: 0,
      revSum: 0,
      revCnt: 0,
    };
    s.orders++;
    s.customers.add(o.customerUniqueId);
    if (o.isEligible) {
      s.itemSales += o.itemSales;
      s.freightValue += o.freightValue;
    }
    if (o.deliveryDays !== null) {
      s.delDaysSum += o.deliveryDays;
      s.delDaysCnt++;
    }
    if (o.isLate !== null) {
      s.delWithTs++;
      if (!o.isLate) s.onTime++;
    }
    for (const r of o.reviews) {
      if (Number.isFinite(r.review_score) && r.review_score >= 1 && r.review_score <= 5) {
        s.revSum += r.review_score;
        s.revCnt++;
      }
    }
    stateAcc.set(o.customerState, s);
  }

  const regionalStats = Array.from(stateAcc.entries())
    .map(([state, v]) => {
      const coords = stateCoords.get(state);
      return {
        state,
        orders: v.orders,
        uniqueCustomers: v.customers.size,
        itemSales: Number(v.itemSales.toFixed(2)),
        freightValue: Number(v.freightValue.toFixed(2)),
        avgFreightRatio:
          v.itemSales > 0 ? Number(((v.freightValue / v.itemSales) * 100).toFixed(1)) : 0,
        onTimeRate: v.delWithTs > 0 ? Number(((v.onTime / v.delWithTs) * 100).toFixed(1)) : null,
        avgDeliveryDays:
          v.delDaysCnt > 0 ? Number((v.delDaysSum / v.delDaysCnt).toFixed(1)) : null,
        avgReviewScore: v.revCnt > 0 ? Number((v.revSum / v.revCnt).toFixed(2)) : null,
        lat: coords ? Number((coords.latSum / coords.count).toFixed(3)) : null,
        lng: coords ? Number((coords.lngSum / coords.count).toFixed(3)) : null,
      };
    })
    .sort((a, b) => b.itemSales - a.itemSales);

  // Category Stats + MoM Growth
  const catAcc = new Map<
    string,
    {
      ptName: string;
      orderIds: Set<string>;
      unitsSold: number;
      itemSales: number;
      freightValue: number;
      revOrderIdsSeen: Set<string>;
      revSum: number;
      revCnt: number;
      delOrderIdsSeen: Set<string>;
      onTime: number;
      delWithTs: number;
      delDaysSum: number;
      delDaysCnt: number;
      salesByMonth: Map<string, number>;
    }
  >();

  const catMonthSales = new Map<string, Map<string, number>>();
  const activeMonthsSet = new Set<string>();

  for (const o of filteredOrders) {
    if (!o.isEligible) continue;
    if (o.monthKey !== 'unknown') activeMonthsSet.add(o.monthKey);
    for (const item of o.matchingItems) {
      const prod = productById.get(item.product_id);
      const ptName = prod?.product_category_name || 'uncategorized';
      const enName = getEnglishCategory(ptName);

      const c = catAcc.get(enName) ?? {
        ptName,
        orderIds: new Set<string>(),
        unitsSold: 0,
        itemSales: 0,
        freightValue: 0,
        revOrderIdsSeen: new Set<string>(),
        revSum: 0,
        revCnt: 0,
        delOrderIdsSeen: new Set<string>(),
        onTime: 0,
        delWithTs: 0,
        delDaysSum: 0,
        delDaysCnt: 0,
        salesByMonth: new Map<string, number>(),
      };

      c.orderIds.add(o.order_id);
      c.unitsSold++;
      const price = Number.isFinite(item.price) && item.price >= 0 ? item.price : 0;
      const freight =
        Number.isFinite(item.freight_value) && item.freight_value >= 0 ? item.freight_value : 0;
      c.itemSales += price;
      c.freightValue += freight;

      if (o.monthKey !== 'unknown') {
        c.salesByMonth.set(o.monthKey, (c.salesByMonth.get(o.monthKey) ?? 0) + price);
        const mMap = catMonthSales.get(o.monthKey) ?? new Map<string, number>();
        mMap.set(enName, (mMap.get(enName) ?? 0) + price);
        catMonthSales.set(o.monthKey, mMap);
      }

      if (!c.revOrderIdsSeen.has(o.order_id)) {
        c.revOrderIdsSeen.add(o.order_id);
        for (const r of o.reviews) {
          if (Number.isFinite(r.review_score) && r.review_score >= 1 && r.review_score <= 5) {
            c.revSum += r.review_score;
            c.revCnt++;
          }
        }
      }
      if (!c.delOrderIdsSeen.has(o.order_id)) {
        c.delOrderIdsSeen.add(o.order_id);
        if (o.isLate !== null) {
          c.delWithTs++;
          if (!o.isLate) c.onTime++;
        }
        if (o.deliveryDays !== null) {
          c.delDaysSum += o.deliveryDays;
          c.delDaysCnt++;
        }
      }

      catAcc.set(enName, c);
    }
  }

  const sortedActiveMonths = Array.from(activeMonthsSet).sort();
  const latestMonthForCat = sortedActiveMonths[sortedActiveMonths.length - 1] ?? '';
  const priorMonthForCat = sortedActiveMonths[sortedActiveMonths.length - 2] ?? '';

  const categoryStats = Array.from(catAcc.entries())
    .map(([category, v]) => {
      const latestMonthSales = latestMonthForCat
        ? Number((v.salesByMonth.get(latestMonthForCat) ?? 0).toFixed(2))
        : 0;
      const priorMonthSales = priorMonthForCat
        ? Number((v.salesByMonth.get(priorMonthForCat) ?? 0).toFixed(2))
        : 0;
      const momGrowthPct =
        priorMonthForCat && priorMonthSales > 0
          ? Number((((latestMonthSales - priorMonthSales) / priorMonthSales) * 100).toFixed(1))
          : null;

      return {
        category,
        ptName: v.ptName,
        orders: v.orderIds.size,
        unitsSold: v.unitsSold,
        itemSales: Number(v.itemSales.toFixed(2)),
        freightValue: Number(v.freightValue.toFixed(2)),
        avgItemPrice: v.unitsSold > 0 ? Number((v.itemSales / v.unitsSold).toFixed(2)) : 0,
        freightRatio:
          v.itemSales > 0 ? Number(((v.freightValue / v.itemSales) * 100).toFixed(1)) : 0,
        avgReviewScore: v.revCnt > 0 ? Number((v.revSum / v.revCnt).toFixed(2)) : null,
        onTimeRate: v.delWithTs > 0 ? Number(((v.onTime / v.delWithTs) * 100).toFixed(1)) : null,
        avgDeliveryDays:
          v.delDaysCnt > 0 ? Number((v.delDaysSum / v.delDaysCnt).toFixed(1)) : null,
        shareOfSales:
          totalItemSales > 0 ? Number(((v.itemSales / totalItemSales) * 100).toFixed(1)) : 0,
        latestMonthSales,
        priorMonthSales,
        momGrowthPct,
      };
    })
    .sort((a, b) => b.itemSales - a.itemSales);

  const topCategories = categoryStats.slice(0, 5).map((c) => c.category);
  const categoryMonthlyTrends = {
    topCategories,
    latestMonth: latestMonthForCat,
    priorMonth: priorMonthForCat,
    rows: Array.from(catMonthSales.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, mMap]) => {
        const row: Record<string, string | number> = { month };
        for (const cat of topCategories) {
          row[cat] = Number((mMap.get(cat) ?? 0).toFixed(2));
        }
        return row;
      }),
  };

  // Seller Stats & Concentration
  const sellerAcc = new Map<
    string,
    {
      orderIds: Set<string>;
      itemsSold: number;
      itemSales: number;
      freightValue: number;
      revOrderIdsSeen: Set<string>;
      revSum: number;
      revCnt: number;
      delOrderIdsSeen: Set<string>;
      onTime: number;
      delWithTs: number;
    }
  >();

  for (const o of filteredOrders) {
    if (!o.isEligible) continue;
    for (const item of o.matchingItems) {
      const sId = item.seller_id || 'unknown';
      const s = sellerAcc.get(sId) ?? {
        orderIds: new Set<string>(),
        itemsSold: 0,
        itemSales: 0,
        freightValue: 0,
        revOrderIdsSeen: new Set<string>(),
        revSum: 0,
        revCnt: 0,
        delOrderIdsSeen: new Set<string>(),
        onTime: 0,
        delWithTs: 0,
      };
      s.orderIds.add(o.order_id);
      s.itemsSold++;
      s.itemSales += Number.isFinite(item.price) && item.price >= 0 ? item.price : 0;
      s.freightValue +=
        Number.isFinite(item.freight_value) && item.freight_value >= 0 ? item.freight_value : 0;

      if (!s.revOrderIdsSeen.has(o.order_id)) {
        s.revOrderIdsSeen.add(o.order_id);
        for (const r of o.reviews) {
          if (Number.isFinite(r.review_score) && r.review_score >= 1 && r.review_score <= 5) {
            s.revSum += r.review_score;
            s.revCnt++;
          }
        }
      }
      if (!s.delOrderIdsSeen.has(o.order_id)) {
        s.delOrderIdsSeen.add(o.order_id);
        if (o.isLate !== null) {
          s.delWithTs++;
          if (!o.isLate) s.onTime++;
        }
      }
      sellerAcc.set(sId, s);
    }
  }

  const sellerStats = Array.from(sellerAcc.entries())
    .map(([sellerId, v]) => {
      const sInfo = sellerById.get(sellerId);
      return {
        sellerId,
        city: sInfo?.seller_city ?? 'unknown',
        state: sInfo?.seller_state ?? 'NA',
        orders: v.orderIds.size,
        itemsSold: v.itemsSold,
        itemSales: Number(v.itemSales.toFixed(2)),
        shareOfSales:
          totalItemSales > 0 ? Number(((v.itemSales / totalItemSales) * 100).toFixed(2)) : 0,
        freightValue: Number(v.freightValue.toFixed(2)),
        avgFreightPerItem:
          v.itemsSold > 0 ? Number((v.freightValue / v.itemsSold).toFixed(2)) : 0,
        onTimeRate: v.delWithTs > 0 ? Number(((v.onTime / v.delWithTs) * 100).toFixed(1)) : null,
        avgReviewScore: v.revCnt > 0 ? Number((v.revSum / v.revCnt).toFixed(2)) : null,
      };
    })
    .sort((a, b) => b.itemSales - a.itemSales);

  const top5SellerSum = sellerStats.slice(0, 5).reduce((s, x) => s + x.itemSales, 0);
  const top10SellerSum = sellerStats.slice(0, 10).reduce((s, x) => s + x.itemSales, 0);
  const top20PctCount = Math.max(1, Math.ceil(sellerStats.length * 0.2));
  const top20PctSellerSum = sellerStats
    .slice(0, top20PctCount)
    .reduce((s, x) => s + x.itemSales, 0);

  const sellerConcentration = {
    totalSellers: sellerStats.length,
    top5SharePct:
      totalItemSales > 0 ? Number(((top5SellerSum / totalItemSales) * 100).toFixed(1)) : 0,
    top10SharePct:
      totalItemSales > 0 ? Number(((top10SellerSum / totalItemSales) * 100).toFixed(1)) : 0,
    top20PctSellersSalesShare:
      totalItemSales > 0 && sellerStats.length > 0
        ? Number(((top20PctSellerSum / totalItemSales) * 100).toFixed(1))
        : 0,
  };

  // Customer Intelligence: RFM + Concentration + New vs Returning + Cohorts
  const custAcc = new Map<
    string,
    {
      state: string;
      city: string;
      lastDate: Date;
      firstMonth: string;
      monthsActive: Set<string>;
      orderCount: number;
      monetary: number;
    }
  >();

  let maxPurchaseTime = 0;
  for (const o of filteredOrders) {
    if (o.order_status !== 'delivered' || !o.purchaseDate) continue;
    if (o.purchaseDate.getTime() > maxPurchaseTime) {
      maxPurchaseTime = o.purchaseDate.getTime();
    }
    const existing = custAcc.get(o.customerUniqueId);
    if (!existing) {
      custAcc.set(o.customerUniqueId, {
        state: o.customerState,
        city: o.customerCity,
        lastDate: o.purchaseDate,
        firstMonth: o.monthKey,
        monthsActive: new Set([o.monthKey]),
        orderCount: 1,
        monetary: o.itemSales,
      });
    } else {
      if (o.purchaseDate.getTime() > existing.lastDate.getTime()) {
        existing.lastDate = o.purchaseDate;
        existing.state = o.customerState;
        existing.city = o.customerCity;
      }
      if (o.monthKey < existing.firstMonth) existing.firstMonth = o.monthKey;
      existing.monthsActive.add(o.monthKey);
      existing.orderCount++;
      existing.monetary += o.itemSales;
    }
  }

  const refTime = maxPurchaseTime > 0 ? maxPurchaseTime + 86400000 : Date.now();
  const referenceDate = maxPurchaseTime > 0 ? toDateKey(new Date(refTime)) : 'N/A';

  const custRawList = Array.from(custAcc.entries()).map(([id, c]) => ({
    id,
    ...c,
    recencyDays: Math.max(1, Math.round((refTime - c.lastDate.getTime()) / 86400000)),
  }));

  const sortedRecencies = custRawList.map((c) => c.recencyDays).sort((a, b) => a - b);
  const sortedMonetary = custRawList.map((c) => c.monetary).sort((a, b) => a - b);

  const rfmRecords: CustomerRfmRecord[] = custRawList.map((c) => {
    const rScore = quintileScore(sortedRecencies, c.recencyDays, true);
    const fScore = c.orderCount === 1 ? 1 : c.orderCount === 2 ? 3 : c.orderCount === 3 ? 4 : 5;
    const mScore = quintileScore(sortedMonetary, c.monetary, false);
    const segment = classifyRfmSegment(rScore, fScore, mScore);
    return {
      customerUniqueId: c.id,
      state: c.state,
      city: c.city,
      lastOrderDate: toDateKey(c.lastDate),
      recencyDays: c.recencyDays,
      frequency: c.orderCount,
      monetary: Number(c.monetary.toFixed(2)),
      rScore,
      fScore,
      mScore,
      rfmCode: `${rScore}${fScore}${mScore}`,
      segment,
    };
  });

  const segmentOrder: RfmSegmentName[] = [
    'Champions',
    'Loyal Customers',
    'Potential Loyalists',
    'New Customers',
    'At Risk',
    'Hibernating',
  ];

  const segAcc = new Map<RfmSegmentName, CustomerRfmRecord[]>();
  for (const s of segmentOrder) segAcc.set(s, []);
  for (const rec of rfmRecords) {
    segAcc.get(rec.segment)!.push(rec);
  }

  const rfmSegments = segmentOrder.map((seg) => {
    const list = segAcc.get(seg)!;
    const n = list.length;
    return {
      segment: seg,
      customers: n,
      share: rfmRecords.length > 0 ? Number(((n / rfmRecords.length) * 100).toFixed(1)) : 0,
      avgRecencyDays:
        n > 0 ? Number((list.reduce((s, x) => s + x.recencyDays, 0) / n).toFixed(0)) : 0,
      avgFrequency:
        n > 0 ? Number((list.reduce((s, x) => s + x.frequency, 0) / n).toFixed(2)) : 0,
      avgMonetary:
        n > 0 ? Number((list.reduce((s, x) => s + x.monetary, 0) / n).toFixed(2)) : 0,
      totalMonetary: Number(list.reduce((s, x) => s + x.monetary, 0).toFixed(2)),
    };
  });

  const freqBuckets = [
    { label: '1 order', count: 0 },
    { label: '2 orders', count: 0 },
    { label: '3 orders', count: 0 },
    { label: '4+ orders', count: 0 },
  ];
  for (const c of custRawList) {
    if (c.orderCount === 1) freqBuckets[0].count++;
    else if (c.orderCount === 2) freqBuckets[1].count++;
    else if (c.orderCount === 3) freqBuckets[2].count++;
    else freqBuckets[3].count++;
  }
  const frequencyDistribution = freqBuckets.map((b) => ({
    bucket: b.label,
    customers: b.count,
    share: custRawList.length > 0 ? Number(((b.count / custRawList.length) * 100).toFixed(1)) : 0,
  }));

  const firstTimeList = custRawList.filter((c) => c.orderCount === 1);
  const repeatList = custRawList.filter((c) => c.orderCount > 1);
  const firstTimeCustomers = firstTimeList.length;
  const repeatCusts = repeatList.length;
  const totalDeliveredOrdersInRfm = custRawList.reduce((s, c) => s + c.orderCount, 0);
  const totalDeliveredMonetary = custRawList.reduce((s, c) => s + c.monetary, 0);

  const ftSales = firstTimeList.reduce((s, c) => s + c.monetary, 0);
  const ftOrders = firstTimeList.reduce((s, c) => s + c.orderCount, 0);
  const repSales = repeatList.reduce((s, c) => s + c.monetary, 0);
  const repOrders = repeatList.reduce((s, c) => s + c.orderCount, 0);

  const newVsReturningComparison: ComputedAnalytics['customerIntelligence']['newVsReturningComparison'] =
    [
      {
        group: 'First-Time Customers (1 Order)',
        customers: firstTimeCustomers,
        customerSharePct:
          custRawList.length > 0
            ? Number(((firstTimeCustomers / custRawList.length) * 100).toFixed(1))
            : 0,
        orders: ftOrders,
        totalItemSales: Number(ftSales.toFixed(2)),
        salesSharePct:
          totalDeliveredMonetary > 0
            ? Number(((ftSales / totalDeliveredMonetary) * 100).toFixed(1))
            : 0,
        avgSpendPerCustomer:
          firstTimeCustomers > 0 ? Number((ftSales / firstTimeCustomers).toFixed(2)) : 0,
        avgOrderValue: ftOrders > 0 ? Number((ftSales / ftOrders).toFixed(2)) : 0,
      },
      {
        group: 'Repeat Customers (2+ Orders)',
        customers: repeatCusts,
        customerSharePct:
          custRawList.length > 0
            ? Number(((repeatCusts / custRawList.length) * 100).toFixed(1))
            : 0,
        orders: repOrders,
        totalItemSales: Number(repSales.toFixed(2)),
        salesSharePct:
          totalDeliveredMonetary > 0
            ? Number(((repSales / totalDeliveredMonetary) * 100).toFixed(1))
            : 0,
        avgSpendPerCustomer: repeatCusts > 0 ? Number((repSales / repeatCusts).toFixed(2)) : 0,
        avgOrderValue: repOrders > 0 ? Number((repSales / repOrders).toFixed(2)) : 0,
      },
    ];

  // Customer Pareto Concentration
  const sortedCustMonetaryDesc = [...custRawList]
    .map((c) => c.monetary)
    .sort((a, b) => b - a);
  const shareTopPct = (pct: number) => {
    if (sortedCustMonetaryDesc.length === 0 || totalDeliveredMonetary <= 0) return 0;
    const take = Math.max(1, Math.ceil(sortedCustMonetaryDesc.length * pct));
    const sum = sortedCustMonetaryDesc.slice(0, take).reduce((s, v) => s + v, 0);
    return Number(((sum / totalDeliveredMonetary) * 100).toFixed(1));
  };
  const concentration = {
    top1PctShare: shareTopPct(0.01),
    top5PctShare: shareTopPct(0.05),
    top10PctShare: shareTopPct(0.1),
    top20PctShare: shareTopPct(0.2),
  };

  // Cohorts (monthly retention heatmap, up to last 12 cohort months)
  const cohortMap = new Map<string, { size: number; activeOffsets: Map<number, number> }>();
  const allMonthsSorted = monthlyTrends.map((m) => m.month);
  const latestMonth = allMonthsSorted[allMonthsSorted.length - 1] ?? '';

  for (const c of custRawList) {
    if (!c.firstMonth || c.firstMonth === 'unknown') continue;
    const coh = cohortMap.get(c.firstMonth) ?? {
      size: 0,
      activeOffsets: new Map<number, number>(),
    };
    coh.size++;
    for (const activeM of c.monthsActive) {
      const diff = monthDiff(c.firstMonth, activeM);
      if (diff >= 0 && diff <= 11) {
        coh.activeOffsets.set(diff, (coh.activeOffsets.get(diff) ?? 0) + 1);
      }
    }
    cohortMap.set(c.firstMonth, coh);
  }

  const cohorts = Array.from(cohortMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([cohortMonth, v]) => {
      const maxOffsetPossible = latestMonth ? monthDiff(cohortMonth, latestMonth) : 0;
      const retentionByMonth: Array<number | null> = [];
      for (let offset = 0; offset < 12; offset++) {
        if (offset > maxOffsetPossible) {
          retentionByMonth.push(null);
        } else {
          const active = v.activeOffsets.get(offset) ?? 0;
          retentionByMonth.push(v.size > 0 ? Number(((active / v.size) * 100).toFixed(1)) : 0);
        }
      }
      return {
        cohortMonth,
        cohortSize: v.size,
        retentionByMonth,
      };
    });

  // Weighted average retention curve across observable cohorts per month offset M+0..M+11
  const cohortRetentionCurve: ComputedAnalytics['customerIntelligence']['cohortRetentionCurve'] = [];
  for (let offset = 0; offset < 12; offset++) {
    let weightedSum = 0;
    let totalSize = 0;
    let cohortCount = 0;
    for (const coh of cohorts) {
      const pct = coh.retentionByMonth[offset];
      if (pct !== null) {
        weightedSum += pct * coh.cohortSize;
        totalSize += coh.cohortSize;
        cohortCount++;
      }
    }
    if (cohortCount > 0 && totalSize > 0) {
      cohortRetentionCurve.push({
        monthOffset: `M+${offset}`,
        avgRetentionPct: Number((weightedSum / totalSize).toFixed(2)),
        cohortCount,
      });
    }
  }

  // Delivery Operations
  let delDaysSum = 0;
  let delDaysCnt = 0;
  let estDaysSum = 0;
  let estDaysCnt = 0;
  let diffDaysSum = 0;
  let diffDaysCnt = 0;

  const delayBuckets = [
    { bucket: 'Early >5d', count: 0, isLate: false },
    { bucket: 'Early 1–5d', count: 0, isLate: false },
    { bucket: 'On-Time (<24h)', count: 0, isLate: false },
    { bucket: 'Late 1–3d', count: 0, isLate: true },
    { bucket: 'Late 4–7d', count: 0, isLate: true },
    { bucket: 'Late >7d', count: 0, isLate: true },
  ];

  for (const o of filteredOrders) {
    if (o.deliveryDays !== null) {
      delDaysSum += o.deliveryDays;
      delDaysCnt++;
    }
    if (o.estimatedDays !== null) {
      estDaysSum += o.estimatedDays;
      estDaysCnt++;
    }
    if (o.delayDays !== null) {
      diffDaysSum += o.delayDays;
      diffDaysCnt++;
      const d = o.delayDays;
      if (d < -5) delayBuckets[0].count++;
      else if (d < -1) delayBuckets[1].count++;
      else if (d <= 0) delayBuckets[2].count++;
      else if (d <= 3) delayBuckets[3].count++;
      else if (d <= 7) delayBuckets[4].count++;
      else delayBuckets[5].count++;
    }
  }

  // Review Analytics
  const scoreCounts = new Map<number, number>([
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 0],
  ]);
  const monthlyRevAcc = new Map<string, { sum: number; count: number }>();
  const delRevAcc = {
    'Delivered On-Time': { sum: 0, count: 0 },
    'Delivered Late': { sum: 0, count: 0 },
    'Canceled / Unavailable': { sum: 0, count: 0 },
    'In-Transit / Other': { sum: 0, count: 0 },
  };

  let reviewsWithComments = 0;
  const themeAcc = new Map<
    string,
    { label: 'Positive Indicator' | 'Friction Indicator'; count: number; scoreSum: number }
  >();
  const sampleComments: ComputedAnalytics['reviewAnalytics']['sampleComments'] = [];

  for (const o of filteredOrders) {
    const delBucket =
      o.order_status === 'canceled' || o.order_status === 'unavailable'
        ? 'Canceled / Unavailable'
        : o.isLate === true
          ? 'Delivered Late'
          : o.isLate === false
            ? 'Delivered On-Time'
            : 'In-Transit / Other';

    for (const r of o.reviews) {
      if (!Number.isFinite(r.review_score) || r.review_score < 1 || r.review_score > 5) continue;
      const rounded = Math.round(r.review_score);
      scoreCounts.set(rounded, (scoreCounts.get(rounded) ?? 0) + 1);

      delRevAcc[delBucket].sum += r.review_score;
      delRevAcc[delBucket].count++;

      const rDate = parseDateSafe(r.review_creation_date) ?? o.purchaseDate;
      if (rDate) {
        const mk = toMonthKey(rDate);
        const mr = monthlyRevAcc.get(mk) ?? { sum: 0, count: 0 };
        mr.sum += r.review_score;
        mr.count++;
        monthlyRevAcc.set(mk, mr);
      }

      const fullText = `${r.review_comment_title} ${r.review_comment_message}`.trim();
      if (fullText) {
        reviewsWithComments++;
        const lower = fullText.toLowerCase();
        for (const kw of POSITIVE_LEXICON) {
          if (lower.includes(kw)) {
            const cur = themeAcc.get(kw) ?? { label: 'Positive Indicator', count: 0, scoreSum: 0 };
            cur.count++;
            cur.scoreSum += r.review_score;
            themeAcc.set(kw, cur);
          }
        }
        for (const kw of NEGATIVE_LEXICON) {
          if (lower.includes(kw)) {
            const cur = themeAcc.get(kw) ?? { label: 'Friction Indicator', count: 0, scoreSum: 0 };
            cur.count++;
            cur.scoreSum += r.review_score;
            themeAcc.set(kw, cur);
          }
        }
        if (sampleComments.length < 24 && r.review_comment_message) {
          sampleComments.push({
            reviewId: r.review_id,
            orderId: o.order_id,
            score: r.review_score,
            title: r.review_comment_title,
            message: r.review_comment_message,
            creationDate: r.review_creation_date,
            deliveryStatus: delBucket,
          });
        }
      }
    }
  }

  const posCount = (scoreCounts.get(4) ?? 0) + (scoreCounts.get(5) ?? 0);
  const neuCount = scoreCounts.get(3) ?? 0;
  const negCount = (scoreCounts.get(1) ?? 0) + (scoreCounts.get(2) ?? 0);

  return {
    datasetSource: dataset.source,
    isEmpty: false,
    dateBounds: { min: minDate, max: maxDate },
    filterOptions,
    kpis: {
      totalOrders: filteredOrders.length,
      eligibleOrders,
      canceledOrUnavailableOrders,
      totalItemSales: Number(totalItemSales.toFixed(2)),
      totalFreightValue: Number(totalFreightValue.toFixed(2)),
      totalPaymentValue: Number(totalPaymentValue.toFixed(2)),
      averageOrderValue: Number(averageOrderValue.toFixed(2)),
      uniqueCustomers: uniqueCustomersAll.size,
      deliveredCustomerCount,
      repeatCustomerCount,
      repeatCustomerRate: Number(repeatCustomerRate.toFixed(2)),
      averageReviewScore: Number(averageReviewScore.toFixed(2)),
      reviewCount,
      onTimeDeliveryRate: Number(onTimeDeliveryRate.toFixed(2)),
      lateDeliveryRate: Number(lateDeliveryRate.toFixed(2)),
      deliveredWithBothTimestamps,
      totalItemsSold,
    },
    monthlyTrends,
    ordersByStatus,
    orderValueDistribution,
    paymentMethods,
    paymentInstallments,
    regionalStats,
    categoryStats,
    categoryMonthlyTrends,
    sellerStats,
    sellerConcentration,
    customerIntelligence: {
      referenceDate,
      uniqueCustomers: custRawList.length,
      firstTimeCustomers,
      repeatCustomers: repeatCusts,
      repeatPurchaseRate:
        custRawList.length > 0
          ? Number(((repeatCusts / custRawList.length) * 100).toFixed(2))
          : 0,
      avgPurchaseFrequency:
        custRawList.length > 0
          ? Number((totalDeliveredOrdersInRfm / custRawList.length).toFixed(2))
          : 0,
      avgObservedSpend:
        custRawList.length > 0
          ? Number((totalDeliveredMonetary / custRawList.length).toFixed(2))
          : 0,
      newVsReturningComparison,
      concentration,
      frequencyDistribution,
      rfmSegments,
      topCustomers: [...rfmRecords].sort((a, b) => b.monetary - a.monetary).slice(0, 50),
      cohorts,
      cohortRetentionCurve,
    },
    deliveryOperations: {
      avgDeliveryDays: delDaysCnt > 0 ? Number((delDaysSum / delDaysCnt).toFixed(1)) : null,
      avgEstimatedDays: estDaysCnt > 0 ? Number((estDaysSum / estDaysCnt).toFixed(1)) : null,
      avgDaysVsEstimate: diffDaysCnt > 0 ? Number((diffDaysSum / diffDaysCnt).toFixed(1)) : null,
      lateDeliveryRate: Number(lateDeliveryRate.toFixed(2)),
      onTimeDeliveryRate: Number(onTimeDeliveryRate.toFixed(2)),
      lateOrderCount,
      onTimeOrderCount,
      deliveredTotal,
      deliveredMissingTimestamps,
      canceledOrUnavailableCount: canceledOrUnavailableOrders,
      delayDistribution: delayBuckets,
    },
    reviewAnalytics: {
      avgReviewScore: Number(averageReviewScore.toFixed(2)),
      totalReviews: reviewCount,
      scoreDistribution: [5, 4, 3, 2, 1].map((score) => {
        const count = scoreCounts.get(score) ?? 0;
        return {
          score,
          count,
          share: reviewCount > 0 ? Number(((count / reviewCount) * 100).toFixed(1)) : 0,
        };
      }),
      sentimentGroups: [
        {
          group: 'Positive (4-5)',
          count: posCount,
          share: reviewCount > 0 ? Number(((posCount / reviewCount) * 100).toFixed(1)) : 0,
        },
        {
          group: 'Neutral (3)',
          count: neuCount,
          share: reviewCount > 0 ? Number(((neuCount / reviewCount) * 100).toFixed(1)) : 0,
        },
        {
          group: 'Negative (1-2)',
          count: negCount,
          share: reviewCount > 0 ? Number(((negCount / reviewCount) * 100).toFixed(1)) : 0,
        },
      ],
      monthlyReviews: Array.from(monthlyRevAcc.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, v]) => ({
          month,
          avgScore: Number((v.sum / v.count).toFixed(2)),
          count: v.count,
        })),
      reviewByDeliveryStatus: Object.entries(delRevAcc)
        .filter(([, v]) => v.count > 0)
        .map(([bucket, v]) => ({
          bucket,
          avgScore: Number((v.sum / v.count).toFixed(2)),
          count: v.count,
        })),
      reviewsWithComments,
      commentThemes: Array.from(themeAcc.entries())
        .map(([theme, v]) => ({
          theme,
          heuristicLabel: v.label,
          mentions: v.count,
          avgScoreWhenMentioned: Number((v.scoreSum / v.count).toFixed(2)),
        }))
        .sort((a, b) => b.mentions - a.mentions)
        .slice(0, 12),
      sampleComments,
    },
    dataQuality,
    assumptionsAndExclusions: [
      'Item Sales = Sum of deduplicated order_item.price. Profit and margin are omitted because product COGS and operating costs are absent from the Olist schema.',
      'Eligible Orders exclude "canceled" and "unavailable" statuses when aggregating Item Sales, Freight Value, and AOV (unless explicitly selected in the Order Status filter).',
      'Double-counting prevention: Order Items, Order Payments, and Order Reviews are deduplicated by primary key and pre-aggregated independently by order_id before linking.',
      'Customer Intelligence & RFM use customer_unique_id (not per-order customer_id) over delivered orders, with tie-safe midpoint quintile ranking.',
      'Late Delivery Rate = Delivered orders where actual delivery timestamp > estimated delivery timestamp, divided by delivered orders with both timestamps valid.',
    ],
  };
}

export function buildAiContextSummary(analytics: ComputedAnalytics, filters: GlobalFilters) {
  return {
    datasetSource:
      analytics.datasetSource === 'demo'
        ? 'Synthetic Demo Dataset (Olist Schema — not real business findings)'
        : 'User-Uploaded CSV Dataset',
    activeFilters: filters,
    isEmptyResult: analytics.isEmpty,
    loadedTablesSummary: analytics.dataQuality.tableStats.map((t) => ({
      table: t.label,
      rows: t.rows,
      duplicateKeys: t.duplicateKeys,
    })),
    kpis: analytics.kpis,
    metricDefinitions: {
      totalItemSales: 'Gross sum of order_item.price on eligible orders (excludes freight and profit/COGS).',
      averageOrderValue: 'Total Item Sales / Eligible Orders.',
      repeatCustomerRate: 'Unique customers (customer_unique_id) with >1 delivered order / all delivered unique customers.',
      lateDeliveryRate: 'Delivered orders arriving after estimated_delivery_date / delivered orders with both timestamps.',
    },
    topCategories: analytics.categoryStats.slice(0, 8),
    bottomCategories: [...analytics.categoryStats].slice(-5),
    monthlyTrends: analytics.monthlyTrends.slice(-12),
    regionalStats: analytics.regionalStats.slice(0, 10),
    rfmReferenceDate: analytics.customerIntelligence.referenceDate,
    rfmSegments: analytics.customerIntelligence.rfmSegments,
    customerConcentration: analytics.customerIntelligence.concentration,
    sellerConcentration: analytics.sellerConcentration,
    deliveryOperations: analytics.deliveryOperations,
    reviewAnalytics: {
      avgReviewScore: analytics.reviewAnalytics.avgReviewScore,
      totalReviews: analytics.reviewAnalytics.totalReviews,
      sentimentGroups: analytics.reviewAnalytics.sentimentGroups,
      reviewByDeliveryStatus: analytics.reviewAnalytics.reviewByDeliveryStatus,
    },
    dataQualityScore: analytics.dataQuality.overallScore,
    assumptions: analytics.assumptionsAndExclusions,
  };
}

export function getTableLabel(key: OlistTableKey): string {
  return OLIST_TABLE_SPECS.find((s) => s.key === key)?.label ?? key;
}

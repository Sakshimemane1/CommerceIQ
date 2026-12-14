import Papa from 'papaparse';
import type {
  CategoryTranslationRow,
  ColumnMeta,
  CustomerRow,
  GeolocationRow,
  OlistDataset,
  OlistTableKey,
  OrderItemRow,
  OrderPaymentRow,
  OrderReviewRow,
  OrderRow,
  ProductRow,
  SellerRow,
  TableMeta,
} from './types';

export const MAX_CSV_FILE_BYTES = 50 * 1024 * 1024; // 50 MB for standard Olist tables
export const MAX_GEOLOCATION_FILE_BYTES = 85 * 1024 * 1024; // 85 MB for olist_geolocation_dataset.csv (~61 MB)
export const MAX_GEOLOCATION_RAW_ROWS = 25_000; // Memory-safe browser ceiling for Data Explorer

export interface TableSpec {
  key: OlistTableKey;
  label: string;
  expectedFileName: string;
  requiredColumns: string[];
  primaryKey: string[];
  description: string;
}

export const OLIST_TABLE_SPECS: TableSpec[] = [
  {
    key: 'orders',
    label: 'Orders',
    expectedFileName: 'olist_orders_dataset.csv',
    requiredColumns: ['order_id', 'customer_id', 'order_status', 'order_purchase_timestamp'],
    primaryKey: ['order_id'],
    description: 'Core order lifecycle timestamps and status.',
  },
  {
    key: 'order_items',
    label: 'Order Items',
    expectedFileName: 'olist_order_items_dataset.csv',
    requiredColumns: ['order_id', 'order_item_id', 'product_id', 'seller_id', 'price', 'freight_value'],
    primaryKey: ['order_id', 'order_item_id'],
    description: 'Line-item prices, freight, product, and seller links.',
  },
  {
    key: 'order_payments',
    label: 'Order Payments',
    expectedFileName: 'olist_order_payments_dataset.csv',
    requiredColumns: ['order_id', 'payment_sequential', 'payment_type', 'payment_installments', 'payment_value'],
    primaryKey: ['order_id', 'payment_sequential'],
    description: 'Payment methods, installments, and settlement amounts.',
  },
  {
    key: 'order_reviews',
    label: 'Order Reviews',
    expectedFileName: 'olist_order_reviews_dataset.csv',
    requiredColumns: ['review_id', 'order_id', 'review_score'],
    primaryKey: ['review_id', 'order_id'],
    description: 'Customer ratings (1–5) and optional review comments.',
  },
  {
    key: 'customers',
    label: 'Customers',
    expectedFileName: 'olist_customers_dataset.csv',
    requiredColumns: ['customer_id', 'customer_unique_id', 'customer_state'],
    primaryKey: ['customer_id'],
    description: 'Maps order customer_id to customer_unique_id and region.',
  },
  {
    key: 'products',
    label: 'Products',
    expectedFileName: 'olist_products_dataset.csv',
    requiredColumns: ['product_id', 'product_category_name'],
    primaryKey: ['product_id'],
    description: 'Product attributes and Portuguese category names.',
  },
  {
    key: 'sellers',
    label: 'Sellers',
    expectedFileName: 'olist_sellers_dataset.csv',
    requiredColumns: ['seller_id', 'seller_city', 'seller_state'],
    primaryKey: ['seller_id'],
    description: 'Marketplace seller locations.',
  },
  {
    key: 'geolocation',
    label: 'Geolocation',
    expectedFileName: 'olist_geolocation_dataset.csv',
    requiredColumns: ['geolocation_zip_code_prefix', 'geolocation_lat', 'geolocation_lng', 'geolocation_state'],
    primaryKey: [],
    description: 'Brazilian ZIP prefix coordinates.',
  },
  {
    key: 'category_translation',
    label: 'Category Translation',
    expectedFileName: 'product_category_name_translation.csv',
    requiredColumns: ['product_category_name', 'product_category_name_english'],
    primaryKey: ['product_category_name'],
    description: 'Maps Portuguese category names to English.',
  },
];

export function detectTableKey(fileName: string, headers: string[]): OlistTableKey | null {
  const normalizedHeaders = new Set(headers.map((h) => h.trim().toLowerCase()));

  // First match by required column signatures (reliable even if file is renamed)
  for (const spec of OLIST_TABLE_SPECS) {
    if (spec.requiredColumns.every((col) => normalizedHeaders.has(col))) {
      return spec.key;
    }
  }

  // Fallback to filename matching
  const lowerName = fileName.toLowerCase();
  for (const spec of OLIST_TABLE_SPECS) {
    if (lowerName.includes(spec.key) || lowerName === spec.expectedFileName) {
      return spec.key;
    }
  }
  return null;
}

function detectColumnType(values: string[]): 'string' | 'number' | 'date' {
  const sample = values.filter((v) => v !== '' && v !== null && v !== undefined).slice(0, 100);
  if (sample.length === 0) return 'string';

  const numericCount = sample.filter((v) => !Number.isNaN(Number(v)) && v.trim() !== '').length;
  if (numericCount / sample.length >= 0.9) return 'number';

  const dateCount = sample.filter(
    (v) => /^\d{4}-\d{2}-\d{2}/.test(v.trim()) && !Number.isNaN(Date.parse(v))
  ).length;
  if (dateCount / sample.length >= 0.85) return 'date';

  return 'string';
}

export function buildTableMeta(
  tableKey: OlistTableKey,
  fileName: string,
  rows: Record<string, string>[]
): TableMeta {
  const spec = OLIST_TABLE_SPECS.find((s) => s.key === tableKey)!;
  const headers = rows.length > 0 ? Object.keys(rows[0]) : spec.requiredColumns;

  const columns: ColumnMeta[] = headers.map((colName) => {
    let missingCount = 0;
    const sampleVals: string[] = [];
    for (let i = 0; i < rows.length; i++) {
      const v = (rows[i][colName] ?? '').trim();
      if (v === '') missingCount++;
      if (i < 120) sampleVals.push(v);
    }
    const missingPct =
      rows.length > 0 ? Number(((missingCount / rows.length) * 100).toFixed(2)) : 0;
    return {
      name: colName,
      detectedType: detectColumnType(sampleVals),
      missingCount,
      missingPct,
    };
  });

  const seenRows = new Set<string>();
  let duplicateRowCount = 0;
  const seenKeys = new Set<string>();
  let primaryKeyDuplicates = 0;

  for (const row of rows) {
    const serialized = headers.map((h) => row[h] ?? '').join('\u0001');
    if (seenRows.has(serialized)) duplicateRowCount++;
    else seenRows.add(serialized);

    if (spec.primaryKey.length > 0) {
      const pk = spec.primaryKey.map((k) => (row[k] ?? '').trim()).join('|');
      if (pk && seenKeys.has(pk)) primaryKeyDuplicates++;
      else if (pk) seenKeys.add(pk);
    }
  }

  return {
    tableKey,
    fileName,
    rowCount: rows.length,
    columnCount: headers.length,
    columns,
    duplicateRowCount,
    primaryKeyValid: primaryKeyDuplicates === 0,
    primaryKeyDuplicates,
    previewRows: rows.slice(0, 10),
  };
}

export interface ParsedUploadResult {
  tableKey: OlistTableKey;
  meta: TableMeta;
  rows: Record<string, string>[];
  notice?: string;
}

export function validateUploadFileCandidate(file: {
  name: string;
  size: number;
  type?: string;
}): void {
  const lowerName = file.name.trim().toLowerCase();
  if (!lowerName.endsWith('.csv')) {
    throw new Error(`Invalid file type for "${file.name}". Only .csv files are accepted.`);
  }
  const allowedMime = new Set([
    '',
    'text/csv',
    'application/csv',
    'application/vnd.ms-excel',
    'text/plain',
  ]);
  if (file.type && !allowedMime.has(file.type.toLowerCase())) {
    throw new Error(
      `Unsupported MIME type "${file.type}" for "${file.name}". Upload a plain UTF-8 CSV file.`
    );
  }
  if (file.size <= 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }
  const isGeolocationName = lowerName.includes('geolocation');
  const maxBytes = isGeolocationName ? MAX_GEOLOCATION_FILE_BYTES : MAX_CSV_FILE_BYTES;
  if (file.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(
      `"${file.name}" exceeds the browser safety limit of ${limitMb} MB (${(
        file.size /
        (1024 * 1024)
      ).toFixed(1)} MB provided).`
    );
  }
}

export function validateParsedHeaders(fileName: string, rawHeaders: string[]): OlistTableKey {
  if (rawHeaders.length === 0) {
    throw new Error(`"${fileName}" contains no header columns.`);
  }
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const h of rawHeaders) {
    const clean = h.trim();
    if (!clean) {
      throw new Error(`"${fileName}" contains a blank column header.`);
    }
    const lower = clean.toLowerCase();
    if (seen.has(lower)) duplicates.push(clean);
    else seen.add(lower);
  }
  if (duplicates.length > 0) {
    throw new Error(
      `"${fileName}" contains duplicate column headers: ${duplicates.slice(0, 5).join(', ')}.`
    );
  }

  const tableKey = detectTableKey(fileName, rawHeaders);
  if (!tableKey) {
    throw new Error(
      `Could not identify Olist table for "${fileName}". Found columns: ${rawHeaders
        .slice(0, 6)
        .join(', ')}.`
    );
  }

  const spec = OLIST_TABLE_SPECS.find((s) => s.key === tableKey)!;
  const normalizedHeaders = new Set(rawHeaders.map((h) => h.trim().toLowerCase()));
  const missingCols = spec.requiredColumns.filter((c) => !normalizedHeaders.has(c));
  if (missingCols.length > 0) {
    throw new Error(
      `"${fileName}" matched ${spec.label}, but is missing required columns: ${missingCols.join(', ')}.`
    );
  }

  return tableKey;
}

/**
 * Compacts geolocation rows by (zip_code_prefix, state) centroid to keep browser memory safe
 * when ingesting the full ~1M-row Olist geolocation CSV.
 */
export function compactGeolocationRows(rows: Record<string, string>[]): {
  compactedRows: Record<string, string>[];
  originalCount: number;
  wasCompacted: boolean;
} {
  if (rows.length <= MAX_GEOLOCATION_RAW_ROWS) {
    return { compactedRows: rows, originalCount: rows.length, wasCompacted: false };
  }

  const buckets = new Map<
    string,
    { zip: string; state: string; city: string; latSum: number; lngSum: number; count: number }
  >();

  for (const r of rows) {
    const zip = (r.geolocation_zip_code_prefix ?? '').trim();
    const state = (r.geolocation_state ?? '').trim().toUpperCase();
    const lat = Number((r.geolocation_lat ?? '').trim());
    const lng = Number((r.geolocation_lng ?? '').trim());
    if (!state || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const key = `${zip}|${state}`;
    const cur = buckets.get(key) ?? {
      zip,
      state,
      city: (r.geolocation_city ?? '').trim(),
      latSum: 0,
      lngSum: 0,
      count: 0,
    };
    cur.latSum += lat;
    cur.lngSum += lng;
    cur.count += 1;
    buckets.set(key, cur);
  }

  const compactedRows: Record<string, string>[] = Array.from(buckets.values()).map((b) => ({
    geolocation_zip_code_prefix: b.zip,
    geolocation_lat: (b.latSum / b.count).toFixed(6),
    geolocation_lng: (b.lngSum / b.count).toFixed(6),
    geolocation_city: b.city,
    geolocation_state: b.state,
  }));

  return { compactedRows, originalCount: rows.length, wasCompacted: true };
}

export function parseCsvString(csvText: string, fileName: string): ParsedUploadResult {
  if (!csvText || !csvText.trim()) {
    throw new Error(`"${fileName}" is empty.`);
  }
  const cleanedText = csvText.replace(/^\uFEFF/, '');
  const replacementCount = (cleanedText.slice(0, 8192).match(/\uFFFD/g) ?? []).length;
  if (replacementCount > 25) {
    throw new Error(
      `"${fileName}" appears to contain invalid character encoding. Re-export as UTF-8 CSV.`
    );
  }

  const seenOriginalHeaders: string[] = [];
  const parsed = Papa.parse<Record<string, string>>(cleanedText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => {
      const cleaned = h.replace(/^\uFEFF/, '').trim();
      seenOriginalHeaders.push(cleaned);
      return cleaned;
    },
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(`CSV parsing failed for "${fileName}": ${parsed.errors[0].message}`);
  }

  const rawHeaders =
    seenOriginalHeaders.length > 0
      ? seenOriginalHeaders
      : parsed.meta.fields ?? (parsed.data[0] ? Object.keys(parsed.data[0]) : []);
  const tableKey = validateParsedHeaders(fileName, rawHeaders);

  if (parsed.data.length === 0) {
    throw new Error(`"${fileName}" contains headers but 0 data rows.`);
  }

  let finalRows = parsed.data;
  let notice: string | undefined;
  if (tableKey === 'geolocation') {
    const compacted = compactGeolocationRows(parsed.data);
    finalRows = compacted.compactedRows;
    if (compacted.wasCompacted) {
      notice = `Geolocation compacted from ${compacted.originalCount.toLocaleString()} raw rows to ${finalRows.length.toLocaleString()} unique ZIP-state centroids for browser memory safety.`;
    }
  }

  const meta = buildTableMeta(tableKey, fileName, finalRows);
  return { tableKey, meta, rows: finalRows, notice };
}

export function parseCsvFile(
  file: File,
  onProgress?: (pct: number) => void
): Promise<ParsedUploadResult> {
  return new Promise((resolve, reject) => {
    try {
      validateUploadFileCandidate(file);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Invalid CSV file.'));
      return;
    }

    onProgress?.(10);

    // Stream-compact large geolocation files directly in chunks to protect browser heap
    const isLargeGeolocation =
      file.name.toLowerCase().includes('geolocation') && file.size > 8 * 1024 * 1024;

    if (isLargeGeolocation) {
      let validatedHeaders = false;
      let rawRowCount = 0;
      const seenOriginalHeaders: string[] = [];
      const geoBuckets = new Map<
        string,
        { zip: string; state: string; city: string; latSum: number; lngSum: number; count: number }
      >();

      Papa.parse<Record<string, string>>(file, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (h) => {
          const cleaned = h.replace(/^\uFEFF/, '').trim();
          seenOriginalHeaders.push(cleaned);
          return cleaned;
        },
        chunkSize: 1024 * 1024,
        chunk: (results, parser) => {
          try {
            if (!validatedHeaders) {
              const rawHeaders =
                seenOriginalHeaders.length > 0
                  ? seenOriginalHeaders
                  : results.meta.fields ?? (results.data[0] ? Object.keys(results.data[0]) : []);
              const detected = validateParsedHeaders(file.name, rawHeaders);
              if (detected !== 'geolocation') {
                throw new Error(`"${file.name}" did not match geolocation headers.`);
              }
              validatedHeaders = true;
            }
            for (const r of results.data) {
              rawRowCount++;
              const zip = (r.geolocation_zip_code_prefix ?? '').trim();
              const state = (r.geolocation_state ?? '').trim().toUpperCase();
              const lat = Number((r.geolocation_lat ?? '').trim());
              const lng = Number((r.geolocation_lng ?? '').trim());
              if (!state || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
              const key = `${zip}|${state}`;
              const cur = geoBuckets.get(key) ?? {
                zip,
                state,
                city: (r.geolocation_city ?? '').trim(),
                latSum: 0,
                lngSum: 0,
                count: 0,
              };
              cur.latSum += lat;
              cur.lngSum += lng;
              cur.count += 1;
              geoBuckets.set(key, cur);
            }
            const pct = Math.min(90, Math.round(10 + (results.meta.cursor / file.size) * 80));
            onProgress?.(pct);
          } catch (err) {
            parser.abort();
            reject(err instanceof Error ? err : new Error(`Failed parsing "${file.name}".`));
          }
        },
        complete: () => {
          if (rawRowCount === 0) {
            reject(new Error(`"${file.name}" contains 0 data rows.`));
            return;
          }
          const compactedRows: Record<string, string>[] = Array.from(geoBuckets.values()).map(
            (b) => ({
              geolocation_zip_code_prefix: b.zip,
              geolocation_lat: (b.latSum / b.count).toFixed(6),
              geolocation_lng: (b.lngSum / b.count).toFixed(6),
              geolocation_city: b.city,
              geolocation_state: b.state,
            })
          );
          const meta = buildTableMeta('geolocation', file.name, compactedRows);
          onProgress?.(100);
          resolve({
            tableKey: 'geolocation',
            meta,
            rows: compactedRows,
            notice: `Streamed and compacted ${rawRowCount.toLocaleString()} geolocation rows into ${compactedRows.length.toLocaleString()} unique ZIP-state centroids.`,
          });
        },
        error: (err) => {
          reject(new Error(`Failed to read "${file.name}": ${err.message}`));
        },
      });
      return;
    }

    const seenOriginalHeaders: string[] = [];
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => {
        const cleaned = h.replace(/^\uFEFF/, '').trim();
        seenOriginalHeaders.push(cleaned);
        return cleaned;
      },
      complete: (results) => {
        onProgress?.(85);
        try {
          if (results.errors.length > 0 && results.data.length === 0) {
            throw new Error(`CSV parsing failed for "${file.name}": ${results.errors[0].message}`);
          }
          const rawHeaders =
            seenOriginalHeaders.length > 0
              ? seenOriginalHeaders
              : results.meta.fields ?? (results.data[0] ? Object.keys(results.data[0]) : []);
          const tableKey = validateParsedHeaders(file.name, rawHeaders);
          if (results.data.length === 0) {
            throw new Error(`"${file.name}" contains headers but 0 data rows.`);
          }

          let finalRows = results.data;
          let notice: string | undefined;
          if (tableKey === 'geolocation') {
            const compacted = compactGeolocationRows(results.data);
            finalRows = compacted.compactedRows;
            if (compacted.wasCompacted) {
              notice = `Geolocation compacted from ${compacted.originalCount.toLocaleString()} rows to ${finalRows.length.toLocaleString()} unique ZIP-state centroids.`;
            }
          }

          const meta = buildTableMeta(tableKey, file.name, finalRows);
          onProgress?.(100);
          resolve({ tableKey, meta, rows: finalRows, notice });
        } catch (err) {
          reject(err instanceof Error ? err : new Error(`Failed processing "${file.name}".`));
        }
      },
      error: (err) => {
        reject(new Error(`Failed to read "${file.name}": ${err.message}`));
      },
    });
  });
}

function toNumber(val: string | undefined, fallback = NaN): number {
  if (val === undefined || val === null) return fallback;
  const trimmed = String(val).trim();
  if (trimmed === '') return fallback;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNumber(val: string | undefined): number | null {
  const n = toNumber(val, NaN);
  return Number.isNaN(n) ? null : n;
}

export function buildDatasetFromRawTables(
  rawTables: Partial<Record<OlistTableKey, Record<string, string>[]>>,
  tableMeta: Partial<Record<OlistTableKey, TableMeta>>,
  source: 'demo' | 'uploaded'
): OlistDataset {
  const orders: OrderRow[] = (rawTables.orders ?? []).map((r) => ({
    order_id: (r.order_id ?? '').trim(),
    customer_id: (r.customer_id ?? '').trim(),
    order_status: (r.order_status ?? '').trim().toLowerCase(),
    order_purchase_timestamp: (r.order_purchase_timestamp ?? '').trim(),
    order_approved_at: (r.order_approved_at ?? '').trim(),
    order_delivered_carrier_date: (r.order_delivered_carrier_date ?? '').trim(),
    order_delivered_customer_date: (r.order_delivered_customer_date ?? '').trim(),
    order_estimated_delivery_date: (r.order_estimated_delivery_date ?? '').trim(),
  }));

  const order_items: OrderItemRow[] = (rawTables.order_items ?? []).map((r) => ({
    order_id: (r.order_id ?? '').trim(),
    order_item_id: toNumber(r.order_item_id, 0),
    product_id: (r.product_id ?? '').trim(),
    seller_id: (r.seller_id ?? '').trim(),
    shipping_limit_date: (r.shipping_limit_date ?? '').trim(),
    price: toNumber(r.price, NaN),
    freight_value: toNumber(r.freight_value, NaN),
  }));

  const order_payments: OrderPaymentRow[] = (rawTables.order_payments ?? []).map((r) => ({
    order_id: (r.order_id ?? '').trim(),
    payment_sequential: toNumber(r.payment_sequential, 1),
    payment_type: (r.payment_type ?? '').trim().toLowerCase(),
    payment_installments: toNumber(r.payment_installments, 1),
    payment_value: toNumber(r.payment_value, NaN),
  }));

  const order_reviews: OrderReviewRow[] = (rawTables.order_reviews ?? []).map((r) => ({
    review_id: (r.review_id ?? '').trim(),
    order_id: (r.order_id ?? '').trim(),
    review_score: toNumber(r.review_score, NaN),
    review_comment_title: (r.review_comment_title ?? '').trim(),
    review_comment_message: (r.review_comment_message ?? '').trim(),
    review_creation_date: (r.review_creation_date ?? '').trim(),
    review_answer_timestamp: (r.review_answer_timestamp ?? '').trim(),
  }));

  const customers: CustomerRow[] = (rawTables.customers ?? []).map((r) => ({
    customer_id: (r.customer_id ?? '').trim(),
    customer_unique_id: (r.customer_unique_id ?? '').trim(),
    customer_zip_code_prefix: (r.customer_zip_code_prefix ?? '').trim(),
    customer_city: (r.customer_city ?? '').trim(),
    customer_state: (r.customer_state ?? '').trim().toUpperCase(),
  }));

  const products: ProductRow[] = (rawTables.products ?? []).map((r) => ({
    product_id: (r.product_id ?? '').trim(),
    product_category_name: (r.product_category_name ?? '').trim(),
    product_name_length: toNullableNumber(r.product_name_lenght ?? r.product_name_length),
    product_description_length: toNullableNumber(
      r.product_description_lenght ?? r.product_description_length
    ),
    product_photos_qty: toNullableNumber(r.product_photos_qty),
    product_weight_g: toNullableNumber(r.product_weight_g),
    product_length_cm: toNullableNumber(r.product_length_cm),
    product_height_cm: toNullableNumber(r.product_height_cm),
    product_width_cm: toNullableNumber(r.product_width_cm),
  }));

  const sellers: SellerRow[] = (rawTables.sellers ?? []).map((r) => ({
    seller_id: (r.seller_id ?? '').trim(),
    seller_zip_code_prefix: (r.seller_zip_code_prefix ?? '').trim(),
    seller_city: (r.seller_city ?? '').trim(),
    seller_state: (r.seller_state ?? '').trim().toUpperCase(),
  }));

  const geolocation: GeolocationRow[] = (rawTables.geolocation ?? []).map((r) => ({
    geolocation_zip_code_prefix: (r.geolocation_zip_code_prefix ?? '').trim(),
    geolocation_lat: toNumber(r.geolocation_lat, NaN),
    geolocation_lng: toNumber(r.geolocation_lng, NaN),
    geolocation_city: (r.geolocation_city ?? '').trim(),
    geolocation_state: (r.geolocation_state ?? '').trim().toUpperCase(),
  }));

  const category_translation: CategoryTranslationRow[] = (
    rawTables.category_translation ?? []
  ).map((r) => ({
    product_category_name: (r.product_category_name ?? '').trim(),
    product_category_name_english: (r.product_category_name_english ?? '').trim(),
  }));

  return {
    source,
    loadedAt: new Date().toISOString(),
    orders,
    order_items,
    order_payments,
    order_reviews,
    customers,
    products,
    sellers,
    geolocation,
    category_translation,
    rawTables,
    tableMeta,
  };
}

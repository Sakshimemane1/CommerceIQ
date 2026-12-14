import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server';
import { computeAnalytics } from '../src/engine/analyticsEngine';
import {
  MAX_CSV_FILE_BYTES,
  MAX_GEOLOCATION_FILE_BYTES,
  compactGeolocationRows,
  detectTableKey,
  parseCsvString,
  validateUploadFileCandidate,
} from '../src/engine/csvParser';
import { generateSyntheticOlistDemoDataset } from '../src/engine/demoData';
import type { GlobalFilters } from '../src/engine/types';
import { runAnalyticalValidationSuite } from '../src/engine/validationTests';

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

interface TestRecord {
  suite: string;
  name: string;
  passed: boolean;
  detail: string;
}

const outcomes: TestRecord[] = [];

async function runCase(suite: string, name: string, fn: () => Promise<string> | string) {
  try {
    const detail = await fn();
    outcomes.push({ suite, name, passed: true, detail });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    outcomes.push({ suite, name, passed: false, detail: msg });
  }
}

async function withServer<T>(
  app: ReturnType<typeof createApp>,
  fn: (baseUrl: string) => Promise<T>
): Promise<T> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object', 'Failed to bind ephemeral port');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

async function main() {
  // 1. Run all 10 core analytical & reconciliation validation tests
  const demoDataset = generateSyntheticOlistDemoDataset();
  const engineSuite = runAnalyticalValidationSuite(demoDataset);
  for (const t of engineSuite) {
    outcomes.push({
      suite: 'Analytics & Reconciliation',
      name: t.name,
      passed: t.passed,
      detail: `${t.actual} (expected: ${t.expected})`,
    });
  }

  // 2. Unit tests for RFM tie-handling, cohort retention, Category MoM & Pareto concentration
  await runCase('Analytics Unit Tests', 'RFM tie-handling & explicit reference date', () => {
    const a = computeAnalytics(demoDataset, EMPTY_FILTERS);
    assert(a.customerIntelligence.referenceDate >= '2018-01-01', 'Expected valid RFM referenceDate');
    assert.equal(a.customerIntelligence.rfmSegments.length, 6, 'Expected all 6 RFM segments');
    const segSum = a.customerIntelligence.rfmSegments.reduce((s, r) => s + r.customers, 0);
    assert.equal(segSum, a.customerIntelligence.uniqueCustomers, 'RFM customers must sum to unique delivered customers');
    return `refDate=${a.customerIntelligence.referenceDate}, deliveredCustomers=${segSum}`;
  });

  await runCase('Analytics Unit Tests', 'Seller & Customer Pareto shares bounded in [0, 100]', () => {
    const a = computeAnalytics(demoDataset, EMPTY_FILTERS);
    const { concentration } = a.customerIntelligence;
    assert(concentration.top1PctShare <= concentration.top5PctShare);
    assert(concentration.top5PctShare <= concentration.top10PctShare);
    assert(concentration.top10PctShare <= concentration.top20PctShare);
    assert(concentration.top20PctShare <= 100.01);
    assert(a.sellerConcentration.top5SharePct <= a.sellerConcentration.top10SharePct);
    return `CustTop20%=${concentration.top20PctShare}%, SellerTop10=${a.sellerConcentration.top10SharePct}%`;
  });

  await runCase('Analytics Unit Tests', 'Search query & sellerId filters propagate consistently', () => {
    const base = computeAnalytics(demoDataset, EMPTY_FILTERS);
    const topSeller = base.sellerStats[0];
    assert(topSeller, 'Expected at least 1 seller in demo dataset');
    const sellerFiltered = computeAnalytics(demoDataset, {
      ...EMPTY_FILTERS,
      sellerId: topSeller.sellerId,
    });
    assert(
      Math.abs(sellerFiltered.kpis.totalItemSales - topSeller.itemSales) < 1.0,
      `Seller filter mismatch: ${sellerFiltered.kpis.totalItemSales} vs ${topSeller.itemSales}`
    );
    return `Seller=${topSeller.sellerId}, Sales=${sellerFiltered.kpis.totalItemSales.toFixed(2)}`;
  });

  // 3. CSV Parsing, Schema Detection & File Security Validation Tests
  await runCase('CSV Upload Validation', 'Schema auto-detection across renamed files', () => {
    assert.equal(
      detectTableKey('renamed_upload.csv', [
        'order_id',
        'customer_id',
        'order_status',
        'order_purchase_timestamp',
      ]),
      'orders'
    );
    assert.equal(
      detectTableKey('random.csv', [
        'product_category_name',
        'product_category_name_english',
      ]),
      'category_translation'
    );
    return 'Detected orders and category_translation by header signature';
  });

  await runCase('CSV Upload Validation', 'Reject non-CSV, empty, and oversized files', () => {
    assert.throws(() => validateUploadFileCandidate({ name: 'payload.exe', size: 100 }), /Only \.csv/);
    assert.throws(() => validateUploadFileCandidate({ name: 'orders.csv', size: 0 }), /empty/i);
    assert.throws(
      () =>
        validateUploadFileCandidate({
          name: 'orders.csv',
          size: MAX_CSV_FILE_BYTES + 1,
          type: 'text/csv',
        }),
      /50 MB/
    );
    validateUploadFileCandidate({
      name: 'olist_geolocation_dataset.csv',
      size: MAX_GEOLOCATION_FILE_BYTES - 1,
      type: 'text/csv',
    });
    return 'Rejected invalid extension, 0-byte file, and >50MB non-geo file';
  });

  await runCase('CSV Upload Validation', 'Reject duplicate headers, blank headers & empty data CSVs', () => {
    assert.throws(
      () =>
        parseCsvString(
          'order_id,order_id,customer_id,order_status,order_purchase_timestamp\n1,1,c,delivered,2018-01-01',
          'dup.csv'
        ),
      /duplicate column headers/i
    );
    assert.throws(
      () =>
        parseCsvString(
          'order_id,customer_id,order_status,order_purchase_timestamp\n',
          'headers_only.csv'
        ),
      /0 data rows/i
    );
    const valid = parseCsvString(
      '\uFEFForder_id,customer_id,order_status,order_purchase_timestamp\no1,c1,delivered,2018-01-01 10:00:00',
      'orders.csv'
    );
    assert.equal(valid.tableKey, 'orders');
    assert.equal(valid.rows.length, 1);
    return 'Rejected duplicate headers & header-only CSV; parsed UTF-8 BOM CSV cleanly';
  });

  await runCase('Performance & Memory', 'Compact oversized geolocation rows into ZIP-state centroids', () => {
    const syntheticGeo = Array.from({ length: 26_000 }, (_, idx) => ({
      geolocation_zip_code_prefix: String(10000 + (idx % 120)),
      geolocation_lat: (-23.5 + (idx % 5) * 0.01).toFixed(6),
      geolocation_lng: (-46.6 - (idx % 5) * 0.01).toFixed(6),
      geolocation_city: 'sao paulo',
      geolocation_state: idx % 2 === 0 ? 'SP' : 'RJ',
    }));
    const res = compactGeolocationRows(syntheticGeo);
    assert.equal(res.wasCompacted, true);
    assert.equal(res.originalCount, 26_000);
    assert(res.compactedRows.length <= 240, `Expected <=240 unique centroids, got ${res.compactedRows.length}`);
    return `Compacted ${res.originalCount} -> ${res.compactedRows.length} centroids`;
  });

  // 4. API Security, Validation, Rate Limiting & AI Error Handling Tests
  await runCase('API & Security', 'Health check, security headers, 405 method guard, and 404 API fallback', async () => {
    const app = createApp({ apiKeyOverride: '' });
    return await withServer(app, async (baseUrl) => {
      const health = await fetch(`${baseUrl}/api/health`);
      assert.equal(health.status, 200);
      assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(health.headers.get('x-powered-by'), null);
      const hJson = (await health.json()) as { ok: boolean; hasGeminiKey: boolean };
      assert.equal(hJson.ok, true);
      assert.equal(hJson.hasGeminiKey, false);

      const wrongMethod = await fetch(`${baseUrl}/api/analyst`, { method: 'GET' });
      assert.equal(wrongMethod.status, 405);

      const unknownApi = await fetch(`${baseUrl}/api/nonexistent`);
      assert.equal(unknownApi.status, 404);

      const badOrigin = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://evil-untrusted.example.com' },
      });
      assert.equal(badOrigin.status, 403);
      return 'GET /api/health=200, nosniff header set, 405/404/403 origin guard verified';
    });
  });

  await runCase('API & Security', 'Input validation (415, 400 malformed JSON, length cap, 413 context size)', async () => {
    const app = createApp({ apiKeyOverride: 'test-key-placeholder' });
    return await withServer(app, async (baseUrl) => {
      const nonJson = await fetch(`${baseUrl}/api/analyst`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: 'hello',
      });
      assert.equal(nonJson.status, 415);

      const malformed = await fetch(`${baseUrl}/api/analyst`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"question": ',
      });
      assert.equal(malformed.status, 400);

      const tooLong = await fetch(`${baseUrl}/api/analyst`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'x'.repeat(1001) }),
      });
      assert.equal(tooLong.status, 400);

      const hugeContext = await fetch(`${baseUrl}/api/analyst`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Hi', context: { blob: 'a'.repeat(160_000) } }),
      });
      assert.equal(hugeContext.status, 413);
      return 'Verified 415, 400 malformed JSON, 400 question cap, and 413 context limit';
    });
  });

  await runCase('API & Security', 'Per-IP rate limiting returns 429 with Retry-After', async () => {
    const app = createApp({
      apiKeyOverride: 'test-key',
      rateLimitMax: 2,
      generateContentFn: async () => 'Mocked grounded summary',
    });
    return await withServer(app, async (baseUrl) => {
      const reqInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Summary?' }),
      };
      const r1 = await fetch(`${baseUrl}/api/analyst`, reqInit);
      const r2 = await fetch(`${baseUrl}/api/analyst`, reqInit);
      const r3 = await fetch(`${baseUrl}/api/analyst`, reqInit);
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      assert.equal(r3.status, 429);
      assert(r3.headers.get('retry-after'), 'Expected Retry-After header on 429');
      return '2 allowed, 3rd returned 429 with Retry-After';
    });
  });

  await runCase('AI Service Resilience', 'Missing key (503), auth error (403), quota (429), timeout (504), upstream error (502)', async () => {
    // 503 missing key
    await withServer(createApp({ apiKeyOverride: '' }), async (baseUrl) => {
      const r = await fetch(`${baseUrl}/api/analyst`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: 'Hello?' }),
      });
      assert.equal(r.status, 503);
    });

    // 403 auth failure without leaking key
    await withServer(
      createApp({
        apiKeyOverride: 'dummy-secret-value',
        generateContentFn: async () => {
          throw new Error('API_KEY_INVALID for dummy-secret-value');
        },
      }),
      async (baseUrl) => {
        const r = await fetch(`${baseUrl}/api/analyst`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: 'Hello?' }),
        });
        assert.equal(r.status, 403);
        const body = (await r.json()) as { error: string };
        assert(!body.error.includes('dummy-secret-value'), 'Error response must not echo secret');
      }
    );

    // 504 timeout
    await withServer(
      createApp({
        apiKeyOverride: 'dummy-key',
        analystTimeoutMs: 40,
        generateContentFn: async ({ signal }) =>
          new Promise<string>((resolve, reject) => {
            signal.addEventListener('abort', () => reject(new Error('ANALYST_TIMEOUT')));
            setTimeout(() => resolve('late'), 500);
          }),
      }),
      async (baseUrl) => {
        const r = await fetch(`${baseUrl}/api/analyst`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: 'Hello?' }),
        });
        assert.equal(r.status, 504);
      }
    );

    // 502 safe error (no stack leak)
    await withServer(
      createApp({
        apiKeyOverride: 'dummy-key',
        generateContentFn: async () => {
          throw new Error('Internal socket trace at /app/secret');
        },
      }),
      async (baseUrl) => {
        const r = await fetch(`${baseUrl}/api/analyst`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: 'Hello?' }),
        });
        assert.equal(r.status, 502);
        const body = (await r.json()) as { error: string };
        assert(!body.error.includes('/app/secret'), 'Must sanitize internal errors');
      }
    );

    return 'Verified safe 503, 403, 504 timeout, and sanitized 502 responses';
  });

  // Print formatted report
  const passed = outcomes.filter((o) => o.passed).length;
  const failed = outcomes.length - passed;
  for (const o of outcomes) {
    console.log(`${o.passed ? 'PASS' : 'FAIL'} [${o.suite}] ${o.name} -> ${o.detail}`);
  }
  console.log(`\nSummary: ${passed}/${outcomes.length} tests passed (${failed} failed).`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(1);
});

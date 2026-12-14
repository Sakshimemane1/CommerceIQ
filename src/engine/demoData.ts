import { buildDatasetFromRawTables, buildTableMeta } from './csvParser';
import type { OlistDataset, OlistTableKey, TableMeta } from './types';

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const BRAZIL_REGIONS = [
  { state: 'SP', city: 'sao paulo', zip: '01310', lat: -23.5505, lng: -46.6333, weight: 0.41, baseDays: 6.5 },
  { state: 'RJ', city: 'rio de janeiro', zip: '20040', lat: -22.9068, lng: -43.1729, weight: 0.13, baseDays: 9.2 },
  { state: 'MG', city: 'belo horizonte', zip: '30130', lat: -19.9167, lng: -43.9345, weight: 0.12, baseDays: 9.8 },
  { state: 'RS', city: 'porto alegre', zip: '90010', lat: -30.0346, lng: -51.2177, weight: 0.06, baseDays: 12.4 },
  { state: 'PR', city: 'curitiba', zip: '80010', lat: -25.4284, lng: -49.2733, weight: 0.06, baseDays: 10.1 },
  { state: 'SC', city: 'florianopolis', zip: '88010', lat: -27.5954, lng: -48.548, weight: 0.04, baseDays: 11.2 },
  { state: 'BA', city: 'salvador', zip: '40010', lat: -12.9777, lng: -38.5016, weight: 0.05, baseDays: 15.8 },
  { state: 'DF', city: 'brasilia', zip: '70040', lat: -15.7975, lng: -47.8919, weight: 0.04, baseDays: 11.6 },
  { state: 'GO', city: 'goiania', zip: '74015', lat: -16.6869, lng: -49.2648, weight: 0.03, baseDays: 12.1 },
  { state: 'PE', city: 'recife', zip: '50010', lat: -8.0476, lng: -34.877, weight: 0.03, baseDays: 16.5 },
  { state: 'CE', city: 'fortaleza', zip: '60010', lat: -3.7319, lng: -38.5267, weight: 0.03, baseDays: 17.2 },
];

const CATEGORIES = [
  { pt: 'cama_mesa_banho', en: 'bed_bath_table', avgPrice: 94, avgFreight: 19, weight: 0.12 },
  { pt: 'beleza_saude', en: 'health_beauty', avgPrice: 128, avgFreight: 18, weight: 0.11 },
  { pt: 'esporte_lazer', en: 'sports_leisure', avgPrice: 116, avgFreight: 20, weight: 0.1 },
  { pt: 'moveis_decoracao', en: 'furniture_decor', avgPrice: 145, avgFreight: 29, weight: 0.09 },
  { pt: 'informatica_acessorios', en: 'computers_accessories', avgPrice: 162, avgFreight: 21, weight: 0.09 },
  { pt: 'utilidades_domesticas', en: 'housewares', avgPrice: 88, avgFreight: 19, weight: 0.08 },
  { pt: 'relogios_presentes', en: 'watches_gifts', avgPrice: 215, avgFreight: 18, weight: 0.07 },
  { pt: 'telefonia', en: 'telephony', avgPrice: 112, avgFreight: 15, weight: 0.06 },
  { pt: 'automotivo', en: 'auto', avgPrice: 138, avgFreight: 24, weight: 0.06 },
  { pt: 'brinquedos', en: 'toys', avgPrice: 104, avgFreight: 19, weight: 0.05 },
  { pt: 'cool_stuff', en: 'cool_stuff', avgPrice: 156, avgFreight: 22, weight: 0.05 },
  { pt: 'ferramentas_jardim', en: 'garden_tools', avgPrice: 109, avgFreight: 23, weight: 0.04 },
  { pt: 'perfumaria', en: 'perfumery', avgPrice: 121, avgFreight: 16, weight: 0.04 },
  { pt: 'eletroportateis', en: 'small_appliances', avgPrice: 265, avgFreight: 27, weight: 0.02 },
  { pt: 'papelaria', en: 'stationery', avgPrice: 62, avgFreight: 15, weight: 0.02 },
];

const POSITIVE_COMMENTS = [
  'Produto excelente, chegou bem antes do prazo e muito bem embalado.',
  'Great quality and fast delivery, exceeded expectations.',
  'Entrega rapida, atendimento excelente, recomendo muito!',
  'Superou minhas expectativas. Muito bom acabamento e chegou no prazo.',
  'Arrived on time and exactly as described in the store.',
];

const NEUTRAL_COMMENTS = [
  'Produto razoavel, demorou um pouco na entrega mas chegou inteiro.',
  'Ok quality for the price, packaging could be better.',
  'Chegou dentro do prazo estimado, produto conforme anuncio.',
];

const NEGATIVE_COMMENTS = [
  'Atraso na entrega, demorou mais de uma semana apos o prazo estimado.',
  'Delivery was very late and carrier tracking did not update.',
  'Produto veio com defeito e caixa amassada, demorou muito para chegar.',
  'Nao gostei, atrasou bastante e o suporte demorou para responder.',
];

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function formatTs(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(
    d.getUTCHours()
  )}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86400000);
}

function pickWeighted<T extends { weight: number }>(items: T[], rng: () => number): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rng() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

export function generateSyntheticOlistDemoDataset(): OlistDataset {
  const rng = createRng(20260419);

  // 1. Category translations
  const categoryTranslationRows = CATEGORIES.map((c) => ({
    product_category_name: c.pt,
    product_category_name_english: c.en,
  }));

  // 2. Geolocation
  const geolocationRows = BRAZIL_REGIONS.map((r) => ({
    geolocation_zip_code_prefix: r.zip,
    geolocation_lat: r.lat.toFixed(6),
    geolocation_lng: r.lng.toFixed(6),
    geolocation_city: r.city,
    geolocation_state: r.state,
  }));

  // 3. Sellers (42 sellers)
  const sellerRows: Record<string, string>[] = [];
  for (let i = 1; i <= 42; i++) {
    const region = i <= 24 ? BRAZIL_REGIONS[0] : BRAZIL_REGIONS[(i - 1) % BRAZIL_REGIONS.length];
    sellerRows.push({
      seller_id: `slr_${String(i).padStart(4, '0')}`,
      seller_zip_code_prefix: region.zip,
      seller_city: region.city,
      seller_state: region.state,
    });
  }

  // 4. Products (90 products)
  const productRows: Record<string, string>[] = [];
  for (let i = 1; i <= 90; i++) {
    const cat = CATEGORIES[(i - 1) % CATEGORIES.length];
    productRows.push({
      product_id: `prd_${String(i).padStart(4, '0')}`,
      product_category_name: cat.pt,
      product_name_lenght: String(Math.round(35 + rng() * 30)),
      product_description_lenght: String(Math.round(280 + rng() * 900)),
      product_photos_qty: String(1 + Math.floor(rng() * 5)),
      product_weight_g: String(Math.round(250 + rng() * 4200)),
      product_length_cm: String(Math.round(16 + rng() * 35)),
      product_height_cm: String(Math.round(6 + rng() * 25)),
      product_width_cm: String(Math.round(12 + rng() * 30)),
    });
  }

  // 5. Unique customers pool (1,680 unique customers -> ~2,200 orders so repeat rates are realistic ~16-22%)
  const uniqueCustomerPool: Array<{
    uniqueId: string;
    region: (typeof BRAZIL_REGIONS)[number];
    loyaltyTier: 'repeat' | 'one_time';
  }> = [];

  for (let i = 1; i <= 1680; i++) {
    const region = pickWeighted(BRAZIL_REGIONS, rng);
    uniqueCustomerPool.push({
      uniqueId: `cust_uniq_${String(i).padStart(5, '0')}`,
      region,
      loyaltyTier: i <= 310 ? 'repeat' : 'one_time',
    });
  }

  // Generate orders from 2017-01 to 2018-08 (20 months with realistic seasonal ramp + Nov Black Friday spike)
  const monthWeights: Array<{ year: number; month: number; count: number }> = [
    { year: 2017, month: 0, count: 42 },
    { year: 2017, month: 1, count: 54 },
    { year: 2017, month: 2, count: 68 },
    { year: 2017, month: 3, count: 72 },
    { year: 2017, month: 4, count: 85 },
    { year: 2017, month: 5, count: 88 },
    { year: 2017, month: 6, count: 96 },
    { year: 2017, month: 7, count: 108 },
    { year: 2017, month: 8, count: 112 },
    { year: 2017, month: 9, count: 118 },
    { year: 2017, month: 10, count: 182 }, // Black Friday spike
    { year: 2017, month: 11, count: 145 },
    { year: 2018, month: 0, count: 152 },
    { year: 2018, month: 1, count: 148 },
    { year: 2018, month: 2, count: 158 },
    { year: 2018, month: 3, count: 162 },
    { year: 2018, month: 4, count: 168 },
    { year: 2018, month: 5, count: 155 },
    { year: 2018, month: 6, count: 152 },
    { year: 2018, month: 7, count: 160 },
  ];

  const customerRows: Record<string, string>[] = [];
  const orderRows: Record<string, string>[] = [];
  const orderItemRows: Record<string, string>[] = [];
  const orderPaymentRows: Record<string, string>[] = [];
  const orderReviewRows: Record<string, string>[] = [];

  let orderSeq = 0;
  let reviewSeq = 0;
  let oneTimeCursor = 310;

  for (const m of monthWeights) {
    for (let k = 0; k < m.count; k++) {
      orderSeq++;
      const orderId = `ord_${String(orderSeq).padStart(6, '0')}`;
      const customerId = `cid_${String(orderSeq).padStart(6, '0')}`;

      // Select customer_unique_id (allow repeat buyers to recur over months)
      let cust;
      if (rng() < 0.34) {
        const idx = Math.floor(rng() * 310);
        cust = uniqueCustomerPool[idx];
      } else {
        cust = uniqueCustomerPool[oneTimeCursor % uniqueCustomerPool.length];
        oneTimeCursor++;
      }

      customerRows.push({
        customer_id: customerId,
        customer_unique_id: cust.uniqueId,
        customer_zip_code_prefix: cust.region.zip,
        customer_city: cust.region.city,
        customer_state: cust.region.state,
      });

      const day = 1 + Math.floor(rng() * 27);
      const hour = Math.floor(rng() * 23);
      const purchaseDate = new Date(Date.UTC(m.year, m.month, day, hour, Math.floor(rng() * 59), 0));
      const approvedDate = addDays(purchaseDate, 0.05 + rng() * 0.9);
      const carrierDate = addDays(approvedDate, 1.1 + rng() * 2.4);

      // Order status distribution (~96.2% delivered, ~1.4% shipped, ~1.2% canceled, ~0.6% invoiced, ~0.6% unavailable)
      const statusRoll = rng();
      let status = 'delivered';
      if (statusRoll > 0.988) status = 'unavailable';
      else if (statusRoll > 0.976) status = 'canceled';
      else if (statusRoll > 0.968) status = 'invoiced';
      else if (statusRoll > 0.954) status = 'shipped';

      const estDays = Math.round(cust.region.baseDays + 5 + rng() * 7);
      const estDate = addDays(purchaseDate, estDays);

      // 8.5% late delivery rate overall, higher in distant northeast states (BA, PE, CE)
      const regionLateProb =
        cust.region.state === 'BA' || cust.region.state === 'PE' || cust.region.state === 'CE'
          ? 0.17
          : cust.region.state === 'RJ'
            ? 0.11
            : 0.06;
      const isLate = rng() < regionLateProb;
      const actualDays = isLate
        ? estDays + 1 + rng() * 8
        : Math.max(2, cust.region.baseDays * (0.75 + rng() * 0.55));
      const deliveredDate = addDays(purchaseDate, actualDays);

      // Intentionally leave 4 delivered orders missing delivery timestamp to exercise Data Quality checks
      const omitDeliveryTs = status === 'delivered' && orderSeq % 590 === 0;

      orderRows.push({
        order_id: orderId,
        customer_id: customerId,
        order_status: status,
        order_purchase_timestamp: formatTs(purchaseDate),
        order_approved_at: status === 'unavailable' ? '' : formatTs(approvedDate),
        order_delivered_carrier_date:
          status === 'delivered' || status === 'shipped' ? formatTs(carrierDate) : '',
        order_delivered_customer_date:
          status === 'delivered' && !omitDeliveryTs ? formatTs(deliveredDate) : '',
        order_estimated_delivery_date: formatTs(estDate),
      });

      // Items (1 to 3 items per order; ~16% multi-item orders)
      const itemCount = rng() < 0.84 ? 1 : rng() < 0.95 ? 2 : 3;
      let orderItemTotal = 0;
      let orderFreightTotal = 0;

      for (let itemIdx = 1; itemIdx <= itemCount; itemIdx++) {
        const prodIdx = Math.floor(rng() * productRows.length);
        const prod = productRows[prodIdx];
        const cat = CATEGORIES.find((c) => c.pt === prod.product_category_name)!;
        const seller = sellerRows[Math.floor(rng() * sellerRows.length)];

        const price = Number((cat.avgPrice * (0.55 + rng() * 1.1)).toFixed(2));
        const freightBase = cat.avgFreight * (cust.region.baseDays / 8.5);
        const freight = Number((freightBase * (0.75 + rng() * 0.65)).toFixed(2));

        orderItemTotal += price;
        orderFreightTotal += freight;

        orderItemRows.push({
          order_id: orderId,
          order_item_id: String(itemIdx),
          product_id: prod.product_id,
          seller_id: seller.seller_id,
          shipping_limit_date: formatTs(addDays(approvedDate, 4)),
          price: price.toFixed(2),
          freight_value: freight.toFixed(2),
        });
      }

      // Payments (~7% split across 2 payment records to test join-multiplication prevention!)
      const totalDue = Number((orderItemTotal + orderFreightTotal).toFixed(2));
      const pRoll = rng();
      if (pRoll < 0.07) {
        const voucherAmt = Number((Math.min(totalDue * 0.35, 35 + rng() * 60)).toFixed(2));
        const remainder = Number((totalDue - voucherAmt).toFixed(2));
        orderPaymentRows.push({
          order_id: orderId,
          payment_sequential: '1',
          payment_type: 'voucher',
          payment_installments: '1',
          payment_value: voucherAmt.toFixed(2),
        });
        orderPaymentRows.push({
          order_id: orderId,
          payment_sequential: '2',
          payment_type: 'credit_card',
          payment_installments: String(1 + Math.floor(rng() * 6)),
          payment_value: remainder.toFixed(2),
        });
      } else {
        let pType = 'credit_card';
        if (pRoll > 0.81) pType = 'boleto';
        else if (pRoll > 0.77) pType = 'voucher';
        else if (pRoll > 0.75) pType = 'debit_card';

        const installments =
          pType === 'credit_card'
            ? totalDue > 250
              ? 2 + Math.floor(rng() * 9)
              : 1 + Math.floor(rng() * 4)
            : 1;

        orderPaymentRows.push({
          order_id: orderId,
          payment_sequential: '1',
          payment_type: pType,
          payment_installments: String(installments),
          payment_value: totalDue.toFixed(2),
        });
      }

      // Reviews (97% of orders have a review; ~2% have 2 reviews)
      if (rng() < 0.97) {
        const reviewCount = rng() < 0.02 ? 2 : 1;
        for (let rIdx = 0; rIdx < reviewCount; rIdx++) {
          reviewSeq++;
          let score = 5;
          if (status === 'canceled' || status === 'unavailable') {
            score = rng() < 0.75 ? 1 : 2;
          } else if (isLate) {
            const lr = rng();
            score = lr < 0.45 ? 1 : lr < 0.72 ? 2 : lr < 0.88 ? 3 : 4;
          } else {
            const sr = rng();
            score = sr < 0.61 ? 5 : sr < 0.84 ? 4 : sr < 0.93 ? 3 : sr < 0.97 ? 2 : 1;
          }

          let title = '';
          let msg = '';
          if (rng() < 0.42) {
            if (score >= 4) {
              title = 'Otimo';
              msg = POSITIVE_COMMENTS[Math.floor(rng() * POSITIVE_COMMENTS.length)];
            } else if (score === 3) {
              title = 'Regular';
              msg = NEUTRAL_COMMENTS[Math.floor(rng() * NEUTRAL_COMMENTS.length)];
            } else {
              title = 'Problema na entrega';
              msg = NEGATIVE_COMMENTS[Math.floor(rng() * NEGATIVE_COMMENTS.length)];
            }
          }

          const revDate = addDays(status === 'delivered' ? deliveredDate : estDate, 1 + rIdx);
          orderReviewRows.push({
            review_id: `rev_${String(reviewSeq).padStart(6, '0')}`,
            order_id: orderId,
            review_score: String(score),
            review_comment_title: title,
            review_comment_message: msg,
            review_creation_date: formatTs(revDate),
            review_answer_timestamp: formatTs(addDays(revDate, 1)),
          });
        }
      }
    }
  }

  // Inject 2 realistic orphan/data quality anomaly records so Data Quality Center surfaces genuine findings
  orderReviewRows.push({
    review_id: 'rev_orphan_001',
    order_id: 'ord_missing_999999',
    review_score: '2',
    review_comment_title: 'Pedido nao encontrado',
    review_comment_message: 'Orphan review record demonstrating referential integrity detection.',
    review_creation_date: '2018-07-12 10:15:00',
    review_answer_timestamp: '2018-07-13 09:00:00',
  });

  const rawTables: Partial<Record<OlistTableKey, Record<string, string>[]>> = {
    orders: orderRows,
    order_items: orderItemRows,
    order_payments: orderPaymentRows,
    order_reviews: orderReviewRows,
    customers: customerRows,
    products: productRows,
    sellers: sellerRows,
    geolocation: geolocationRows,
    category_translation: categoryTranslationRows,
  };

  const tableMeta: Partial<Record<OlistTableKey, TableMeta>> = {
    orders: buildTableMeta('orders', 'synthetic_olist_orders.csv', orderRows),
    order_items: buildTableMeta('order_items', 'synthetic_olist_order_items.csv', orderItemRows),
    order_payments: buildTableMeta('order_payments', 'synthetic_olist_order_payments.csv', orderPaymentRows),
    order_reviews: buildTableMeta('order_reviews', 'synthetic_olist_order_reviews.csv', orderReviewRows),
    customers: buildTableMeta('customers', 'synthetic_olist_customers.csv', customerRows),
    products: buildTableMeta('products', 'synthetic_olist_products.csv', productRows),
    sellers: buildTableMeta('sellers', 'synthetic_olist_sellers.csv', sellerRows),
    geolocation: buildTableMeta('geolocation', 'synthetic_olist_geolocation.csv', geolocationRows),
    category_translation: buildTableMeta(
      'category_translation',
      'synthetic_product_category_translation.csv',
      categoryTranslationRows
    ),
  };

  return buildDatasetFromRawTables(rawTables, tableMeta, 'demo');
}

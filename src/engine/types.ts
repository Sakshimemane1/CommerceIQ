export type OlistTableKey =
  | 'orders'
  | 'order_items'
  | 'order_payments'
  | 'order_reviews'
  | 'customers'
  | 'products'
  | 'sellers'
  | 'geolocation'
  | 'category_translation';

export interface OrderRow {
  order_id: string;
  customer_id: string;
  order_status: string;
  order_purchase_timestamp: string;
  order_approved_at: string;
  order_delivered_carrier_date: string;
  order_delivered_customer_date: string;
  order_estimated_delivery_date: string;
}

export interface OrderItemRow {
  order_id: string;
  order_item_id: number;
  product_id: string;
  seller_id: string;
  shipping_limit_date: string;
  price: number;
  freight_value: number;
}

export interface OrderPaymentRow {
  order_id: string;
  payment_sequential: number;
  payment_type: string;
  payment_installments: number;
  payment_value: number;
}

export interface OrderReviewRow {
  review_id: string;
  order_id: string;
  review_score: number;
  review_comment_title: string;
  review_comment_message: string;
  review_creation_date: string;
  review_answer_timestamp: string;
}

export interface CustomerRow {
  customer_id: string;
  customer_unique_id: string;
  customer_zip_code_prefix: string;
  customer_city: string;
  customer_state: string;
}

export interface ProductRow {
  product_id: string;
  product_category_name: string;
  product_name_length: number | null;
  product_description_length: number | null;
  product_photos_qty: number | null;
  product_weight_g: number | null;
  product_length_cm: number | null;
  product_height_cm: number | null;
  product_width_cm: number | null;
}

export interface SellerRow {
  seller_id: string;
  seller_zip_code_prefix: string;
  seller_city: string;
  seller_state: string;
}

export interface GeolocationRow {
  geolocation_zip_code_prefix: string;
  geolocation_lat: number;
  geolocation_lng: number;
  geolocation_city: string;
  geolocation_state: string;
}

export interface CategoryTranslationRow {
  product_category_name: string;
  product_category_name_english: string;
}

export interface OlistDataset {
  source: 'demo' | 'uploaded';
  loadedAt: string;
  orders: OrderRow[];
  order_items: OrderItemRow[];
  order_payments: OrderPaymentRow[];
  order_reviews: OrderReviewRow[];
  customers: CustomerRow[];
  products: ProductRow[];
  sellers: SellerRow[];
  geolocation: GeolocationRow[];
  category_translation: CategoryTranslationRow[];
  rawTables: Partial<Record<OlistTableKey, Record<string, string>[]>>;
  tableMeta: Partial<Record<OlistTableKey, TableMeta>>;
}

export interface ColumnMeta {
  name: string;
  detectedType: 'string' | 'number' | 'date';
  missingCount: number;
  missingPct: number;
}

export interface TableMeta {
  tableKey: OlistTableKey;
  fileName: string;
  rowCount: number;
  columnCount: number;
  columns: ColumnMeta[];
  duplicateRowCount: number;
  primaryKeyValid: boolean;
  primaryKeyDuplicates: number;
  previewRows: Record<string, string>[];
}

export interface GlobalFilters {
  dateStart: string;
  dateEnd: string;
  state: string;
  category: string;
  sellerId: string;
  orderStatus: string;
  paymentType: string;
  searchQuery: string;
}

export interface ProblematicRecord {
  id: string;
  table: OlistTableKey;
  issueType:
    | 'Duplicate Primary Key'
    | 'Missing Required Value'
    | 'Invalid Timestamp'
    | 'Impossible Timestamp Sequence'
    | 'Invalid Numeric Value'
    | 'Orphan Foreign Key'
    | 'Missing Delivery Timestamp';
  severity: 'High' | 'Medium' | 'Low';
  recordKey: string;
  details: string;
  rawSample: Record<string, unknown>;
}

export interface ReconciliationSummary {
  ordersRawCount: number;
  ordersDeduplicatedCount: number;
  ordersDuplicateKeysRemoved: number;
  itemsRawCount: number;
  itemsDeduplicatedCount: number;
  itemsDuplicateKeysRemoved: number;
  itemsOrphanOrderCount: number;
  rawItemSalesTotal: number;
  deduplicatedItemSalesTotal: number;
  orphanItemSalesExcluded: number;
  canceledOrUnavailableItemSalesExcluded: number;
  eligibleItemSalesTotal: number;
  paymentsRawCount: number;
  paymentsDeduplicatedCount: number;
  reviewsRawCount: number;
  reviewsDeduplicatedCount: number;
}

export interface DataQualityReport {
  overallScore: number;
  scoreBreakdown: {
    completenessScore: number;
    uniquenessScore: number;
    validityScore: number;
    integrityScore: number;
    weights: string;
  };
  tableStats: Array<{
    table: OlistTableKey;
    label: string;
    fileName: string;
    rows: number;
    missingCells: number;
    missingPct: number;
    duplicateRows: number;
    duplicateKeys: number;
    invalidDates: number;
    impossibleSequences: number;
    invalidNumbers: number;
  }>;
  columnMissingStats: Array<{
    table: OlistTableKey;
    tableLabel: string;
    column: string;
    detectedType: string;
    rowCount: number;
    missingCount: number;
    missingPct: number;
  }>;
  referentialChecks: Array<{
    name: string;
    fromTable: OlistTableKey;
    toTable: OlistTableKey;
    checkedRows: number;
    orphanCount: number;
    status: 'Pass' | 'Warning' | 'Issue';
  }>;
  joinMultiplicationRisks: Array<{
    relationship: string;
    multiRecordOrders: number;
    maxPerOrder: number;
    mitigation: string;
  }>;
  reconciliation: ReconciliationSummary;
  problematicRecords: ProblematicRecord[];
}

export type RfmSegmentName =
  | 'Champions'
  | 'Loyal Customers'
  | 'Potential Loyalists'
  | 'New Customers'
  | 'At Risk'
  | 'Hibernating';

export interface CustomerRfmRecord {
  customerUniqueId: string;
  state: string;
  city: string;
  lastOrderDate: string;
  recencyDays: number;
  frequency: number;
  monetary: number;
  rScore: number;
  fScore: number;
  mScore: number;
  rfmCode: string;
  segment: RfmSegmentName;
}

export interface ComputedAnalytics {
  datasetSource: 'demo' | 'uploaded';
  isEmpty: boolean;
  dateBounds: { min: string; max: string };
  filterOptions: {
    states: string[];
    categories: string[];
    sellers: Array<{ id: string; state: string; city: string }>;
    statuses: string[];
    paymentTypes: string[];
  };
  kpis: {
    totalOrders: number;
    eligibleOrders: number;
    canceledOrUnavailableOrders: number;
    totalItemSales: number;
    totalFreightValue: number;
    totalPaymentValue: number;
    averageOrderValue: number;
    uniqueCustomers: number;
    deliveredCustomerCount: number;
    repeatCustomerCount: number;
    repeatCustomerRate: number;
    averageReviewScore: number;
    reviewCount: number;
    onTimeDeliveryRate: number;
    lateDeliveryRate: number;
    deliveredWithBothTimestamps: number;
    totalItemsSold: number;
  };
  monthlyTrends: Array<{
    month: string;
    orders: number;
    eligibleOrders: number;
    itemSales: number;
    freightValue: number;
    aov: number;
    uniqueCustomers: number;
    newCustomers: number;
    returningCustomers: number;
    repeatCustomers: number;
    repeatRate: number;
    avgReviewScore: number | null;
    onTimeRate: number | null;
  }>;
  ordersByStatus: Array<{
    status: string;
    count: number;
    share: number;
  }>;
  orderValueDistribution: Array<{
    bucket: string;
    count: number;
    share: number;
  }>;
  paymentMethods: Array<{
    paymentType: string;
    count: number;
    totalValue: number;
    shareOfValue: number;
    avgInstallments: number;
  }>;
  paymentInstallments: Array<{
    installments: string;
    count: number;
    totalValue: number;
    avgTicket: number;
  }>;
  regionalStats: Array<{
    state: string;
    orders: number;
    uniqueCustomers: number;
    itemSales: number;
    freightValue: number;
    avgFreightRatio: number;
    onTimeRate: number | null;
    avgDeliveryDays: number | null;
    avgReviewScore: number | null;
    lat: number | null;
    lng: number | null;
  }>;
  categoryStats: Array<{
    category: string;
    ptName: string;
    orders: number;
    unitsSold: number;
    itemSales: number;
    freightValue: number;
    avgItemPrice: number;
    freightRatio: number;
    avgReviewScore: number | null;
    onTimeRate: number | null;
    avgDeliveryDays: number | null;
    shareOfSales: number;
    latestMonthSales: number;
    priorMonthSales: number;
    momGrowthPct: number | null;
  }>;
  categoryMonthlyTrends: {
    topCategories: string[];
    latestMonth: string;
    priorMonth: string;
    rows: Array<Record<string, string | number>>;
  };
  sellerStats: Array<{
    sellerId: string;
    city: string;
    state: string;
    orders: number;
    itemsSold: number;
    itemSales: number;
    shareOfSales: number;
    freightValue: number;
    avgFreightPerItem: number;
    onTimeRate: number | null;
    avgReviewScore: number | null;
  }>;
  sellerConcentration: {
    totalSellers: number;
    top5SharePct: number;
    top10SharePct: number;
    top20PctSellersSalesShare: number;
  };
  customerIntelligence: {
    referenceDate: string;
    uniqueCustomers: number;
    firstTimeCustomers: number;
    repeatCustomers: number;
    repeatPurchaseRate: number;
    avgPurchaseFrequency: number;
    avgObservedSpend: number;
    newVsReturningComparison: Array<{
      group: 'First-Time Customers (1 Order)' | 'Repeat Customers (2+ Orders)';
      customers: number;
      customerSharePct: number;
      orders: number;
      totalItemSales: number;
      salesSharePct: number;
      avgSpendPerCustomer: number;
      avgOrderValue: number;
    }>;
    concentration: {
      top1PctShare: number;
      top5PctShare: number;
      top10PctShare: number;
      top20PctShare: number;
    };
    frequencyDistribution: Array<{ bucket: string; customers: number; share: number }>;
    rfmSegments: Array<{
      segment: RfmSegmentName;
      customers: number;
      share: number;
      avgRecencyDays: number;
      avgFrequency: number;
      avgMonetary: number;
      totalMonetary: number;
    }>;
    topCustomers: CustomerRfmRecord[];
    cohorts: Array<{
      cohortMonth: string;
      cohortSize: number;
      retentionByMonth: Array<number | null>;
    }>;
    cohortRetentionCurve: Array<{
      monthOffset: string;
      avgRetentionPct: number;
      cohortCount: number;
    }>;
  };
  deliveryOperations: {
    avgDeliveryDays: number | null;
    avgEstimatedDays: number | null;
    avgDaysVsEstimate: number | null;
    lateDeliveryRate: number;
    onTimeDeliveryRate: number;
    lateOrderCount: number;
    onTimeOrderCount: number;
    deliveredTotal: number;
    deliveredMissingTimestamps: number;
    canceledOrUnavailableCount: number;
    delayDistribution: Array<{
      bucket: string;
      count: number;
      isLate: boolean;
    }>;
  };
  reviewAnalytics: {
    avgReviewScore: number;
    totalReviews: number;
    scoreDistribution: Array<{ score: number; count: number; share: number }>;
    sentimentGroups: Array<{
      group: 'Positive (4-5)' | 'Neutral (3)' | 'Negative (1-2)';
      count: number;
      share: number;
    }>;
    monthlyReviews: Array<{
      month: string;
      avgScore: number;
      count: number;
    }>;
    reviewByDeliveryStatus: Array<{
      bucket: string;
      avgScore: number;
      count: number;
    }>;
    reviewsWithComments: number;
    commentThemes: Array<{
      theme: string;
      heuristicLabel: 'Positive Indicator' | 'Friction Indicator';
      mentions: number;
      avgScoreWhenMentioned: number;
    }>;
    sampleComments: Array<{
      reviewId: string;
      orderId: string;
      score: number;
      title: string;
      message: string;
      creationDate: string;
      deliveryStatus: string;
    }>;
  };
  dataQuality: DataQualityReport;
  assumptionsAndExclusions: string[];
}

export type NavSection =
  | 'overview'
  | 'revenue'
  | 'customers'
  | 'products'
  | 'sellers'
  | 'delivery'
  | 'reviews'
  | 'kpi-dictionary'
  | 'explorer'
  | 'quality'
  | 'reports'
  | 'settings';

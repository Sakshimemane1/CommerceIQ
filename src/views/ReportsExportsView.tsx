import { Download, Printer } from 'lucide-react';
import type { ComputedAnalytics, GlobalFilters } from '../engine/types';
import { downloadCsv, formatBRL, formatInt, formatPct, formatScore } from '../utils/formatters';

interface ReportsExportsViewProps {
  analytics: ComputedAnalytics;
  filters: GlobalFilters;
}

export function ReportsExportsView({ analytics, filters }: ReportsExportsViewProps) {
  const { kpis } = analytics;
  const topCat = analytics.categoryStats[0];
  const topState = analytics.regionalStats[0];
  const worstLateState = [...analytics.regionalStats]
    .filter((r) => r.onTimeRate !== null && r.orders >= 10)
    .sort((a, b) => (a.onTimeRate ?? 100) - (b.onTimeRate ?? 100))[0];

  const exportKpiCsv = () => {
    downloadCsv('commerceiq_kpi_summary.csv', [
      { metric: 'Dataset Source', value: analytics.datasetSource, filter_scope: JSON.stringify(filters) },
      { metric: 'Total Orders', value: kpis.totalOrders, filter_scope: '' },
      { metric: 'Eligible Orders (Excl. Canceled/Unavailable)', value: kpis.eligibleOrders, filter_scope: '' },
      { metric: 'Total Item Sales (BRL)', value: kpis.totalItemSales, filter_scope: '' },
      { metric: 'Total Freight Value (BRL)', value: kpis.totalFreightValue, filter_scope: '' },
      { metric: 'Average Order Value (BRL)', value: kpis.averageOrderValue, filter_scope: '' },
      { metric: 'Unique Customers', value: kpis.uniqueCustomers, filter_scope: '' },
      { metric: 'Repeat Customer Rate (%)', value: kpis.repeatCustomerRate, filter_scope: '' },
      { metric: 'Average Review Score', value: kpis.averageReviewScore, filter_scope: '' },
      { metric: 'On-Time Delivery Rate (%)', value: kpis.onTimeDeliveryRate, filter_scope: '' },
      { metric: 'Late Delivery Rate (%)', value: kpis.lateDeliveryRate, filter_scope: '' },
      { metric: 'Data Quality Score (/100)', value: analytics.dataQuality.overallScore, filter_scope: '' },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Reports & Exports</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Download filtered analytical tables, export KPI summaries, or print an executive briefing. All exports reflect currently active filters.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#152a45] whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          Print / Save Executive Report PDF
        </button>
      </div>

      {/* Export Actions Grid */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 no-print">
        <h3 className="text-[15px] font-semibold text-slate-900 mb-3">Filtered CSV Export Center</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={exportKpiCsv}
            className="flex items-center justify-between px-4 py-3 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-900">Executive KPI Summary</div>
              <div className="text-[11px] text-slate-500">All 8 core KPIs + filter scope</div>
            </div>
            <Download className="w-4 h-4 text-slate-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => downloadCsv('commerceiq_monthly_trends.csv', analytics.monthlyTrends)}
            className="flex items-center justify-between px-4 py-3 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-900">Monthly Trends</div>
              <div className="text-[11px] text-slate-500">{analytics.monthlyTrends.length} months</div>
            </div>
            <Download className="w-4 h-4 text-slate-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => downloadCsv('commerceiq_category_analytics.csv', analytics.categoryStats)}
            className="flex items-center justify-between px-4 py-3 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-900">Product Categories</div>
              <div className="text-[11px] text-slate-500">{analytics.categoryStats.length} categories</div>
            </div>
            <Download className="w-4 h-4 text-slate-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => downloadCsv('commerceiq_regional_performance.csv', analytics.regionalStats)}
            className="flex items-center justify-between px-4 py-3 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-900">Regional State Metrics</div>
              <div className="text-[11px] text-slate-500">{analytics.regionalStats.length} states</div>
            </div>
            <Download className="w-4 h-4 text-slate-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => downloadCsv('commerceiq_seller_performance.csv', analytics.sellerStats)}
            className="flex items-center justify-between px-4 py-3 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-900">Seller Performance</div>
              <div className="text-[11px] text-slate-500">{analytics.sellerStats.length} sellers</div>
            </div>
            <Download className="w-4 h-4 text-slate-500 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              downloadCsv('commerceiq_rfm_segments.csv', analytics.customerIntelligence.rfmSegments)
            }
            className="flex items-center justify-between px-4 py-3 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-900">Customer RFM Segments</div>
              <div className="text-[11px] text-slate-500">6 behavioral segments</div>
            </div>
            <Download className="w-4 h-4 text-slate-500 shrink-0" />
          </button>
        </div>
      </section>

      {/* Print-Friendly Executive Briefing Document */}
      <article className="bg-white border border-slate-200 rounded-lg p-8 space-y-6">
        <div className="border-b border-slate-200 pb-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#1e3a5f]">CommerceIQ Executive Summary</div>
            <h2 className="text-2xl font-semibold text-slate-900 mt-1">
              E-Commerce Performance & Operations Briefing
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Data Source:{' '}
              {analytics.datasetSource === 'demo'
                ? 'Synthetic Demo Dataset (Olist Schema)'
                : 'User-Uploaded Olist Dataset'}
              {' · '}
              Date Range: {filters.dateStart || analytics.dateBounds.min || 'All'} to{' '}
              {filters.dateEnd || analytics.dateBounds.max || 'All'}
              {filters.state ? ` · State: ${filters.state}` : ''}
              {filters.category ? ` · Category: ${filters.category}` : ''}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500 font-mono tabular-nums">
            <div>Generated {new Date().toISOString().slice(0, 10)}</div>
            <div>Data Quality Score: {analytics.dataQuality.overallScore}/100</div>
          </div>
        </div>

        {/* Summary Narrative */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-slate-700 leading-relaxed">
          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-slate-900">Commercial Performance</h4>
            <p className="text-xs text-slate-600">
              Across <strong>{formatInt(kpis.eligibleOrders)}</strong> eligible orders, total Item Sales reached{' '}
              <strong>{formatBRL(kpis.totalItemSales)}</strong> with an Average Order Value of{' '}
              <strong>{formatBRL(kpis.averageOrderValue)}</strong> and total freight of{' '}
              <strong>{formatBRL(kpis.totalFreightValue)}</strong>.
              {topCat && (
                <>
                  {' '}
                  The top category is <strong>{topCat.category}</strong> ({formatPct(topCat.shareOfSales)} of item sales).
                </>
              )}
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-slate-900">Customer Retention</h4>
            <p className="text-xs text-slate-600">
              Consolidated by <code className="font-mono">customer_unique_id</code>,{' '}
              <strong>{formatInt(kpis.uniqueCustomers)}</strong> unique shoppers were observed. Among{' '}
              <strong>{formatInt(kpis.deliveredCustomerCount)}</strong> customers with delivered orders,{' '}
              <strong>{formatPct(kpis.repeatCustomerRate)}</strong> ({formatInt(kpis.repeatCustomerCount)} customers) placed repeat orders.
            </p>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-slate-900">Fulfillment & Satisfaction</h4>
            <p className="text-xs text-slate-600">
              On-time delivery stands at <strong>{formatPct(kpis.onTimeDeliveryRate)}</strong> with an average customer rating of{' '}
              <strong>{formatScore(kpis.averageReviewScore)} / 5.0</strong>.
              {topState && <> Highest volume state is <strong>{topState.state}</strong>.</>}
              {worstLateState && worstLateState.onTimeRate !== null && (
                <>
                  {' '}
                  Lowest SLA compliance among active states is <strong>{worstLateState.state}</strong> ({formatPct(worstLateState.onTimeRate)} on-time).
                </>
              )}
            </p>
          </div>
        </div>

        {/* Summary Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                <th className="px-3 py-2 font-medium">Top Categories</th>
                <th className="px-3 py-2 font-medium text-right">Units Sold</th>
                <th className="px-3 py-2 font-medium text-right">Item Sales</th>
                <th className="px-3 py-2 font-medium text-right">Avg Price</th>
                <th className="px-3 py-2 font-medium text-right">On-Time %</th>
                <th className="px-3 py-2 font-medium text-right">Review Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {analytics.categoryStats.slice(0, 8).map((c) => (
                <tr key={c.category}>
                  <td className="px-3 py-2 font-sans font-medium text-slate-900">{c.category}</td>
                  <td className="px-3 py-2 text-right">{formatInt(c.unitsSold)}</td>
                  <td className="px-3 py-2 text-right">{formatBRL(c.itemSales)}</td>
                  <td className="px-3 py-2 text-right">{formatBRL(c.avgItemPrice)}</td>
                  <td className="px-3 py-2 text-right">
                    {c.onTimeRate !== null ? formatPct(c.onTimeRate) : '—'}
                  </td>
                  <td className="px-3 py-2 text-right">{formatScore(c.avgReviewScore)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Exclusions & Assumptions */}
        <div className="pt-4 border-t border-slate-200">
          <h4 className="text-xs font-semibold text-slate-900 mb-2">Analytical Definitions & Exclusions</h4>
          <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
            {analytics.assumptionsAndExclusions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      </article>
    </div>
  );
}

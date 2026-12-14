import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { KpiCard } from '../components/KpiCard';
import type { ComputedAnalytics } from '../engine/types';
import { formatBRL, formatInt, formatPct } from '../utils/formatters';

interface CustomerIntelligenceViewProps {
  analytics: ComputedAnalytics;
}

function getHeatColor(val: number | null): string {
  if (val === null) return 'bg-slate-50 text-slate-300';
  if (val >= 50) return 'bg-[#1e3a5f] text-white';
  if (val >= 15) return 'bg-blue-700 text-white';
  if (val >= 6) return 'bg-blue-500 text-white';
  if (val >= 2.5) return 'bg-blue-200 text-slate-900';
  if (val > 0) return 'bg-blue-50 text-slate-800';
  return 'bg-slate-50 text-slate-400';
}

export function CustomerIntelligenceView({ analytics }: CustomerIntelligenceViewProps) {
  const { customerIntelligence } = analytics;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Customer Intelligence & RFM</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Consolidated by <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">customer_unique_id</code> across delivered orders · RFM Reference Date:{' '}
          <span className="font-mono font-medium text-slate-700">{customerIntelligence.referenceDate}</span> (max delivered order date + 1 day)
        </p>
      </div>

      {/* Customer KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <KpiCard
          label="Delivered Customers"
          value={formatInt(customerIntelligence.uniqueCustomers)}
          definition="Unique customer_unique_id count with at least one delivered order in the active filter scope."
        />
        <KpiCard
          label="First-Time Buyers"
          value={formatInt(customerIntelligence.firstTimeCustomers)}
          definition="Unique customers with exactly 1 delivered order."
        />
        <KpiCard
          label="Repeat Buyers"
          value={formatInt(customerIntelligence.repeatCustomers)}
          definition="Unique customers with 2 or more distinct delivered orders."
        />
        <KpiCard
          label="Repeat Purchase Rate"
          value={formatPct(customerIntelligence.repeatPurchaseRate)}
          tone={customerIntelligence.repeatPurchaseRate >= 10 ? 'positive' : 'neutral'}
          definition="Repeat buyers divided by total delivered unique customers."
        />
        <KpiCard
          label="Purchase Frequency"
          value={customerIntelligence.avgPurchaseFrequency.toFixed(2)}
          definition="Mean delivered orders per unique customer."
        />
        <KpiCard
          label="Avg Observed Spend"
          value={formatBRL(customerIntelligence.avgObservedSpend)}
          subtext="Historical only (not predictive LTV)"
          definition="Observed cumulative item sales per unique delivered customer within the selected window. Not a predictive lifetime value forecast."
        />
      </div>

      {/* RFM Methodology & Concentration Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-2">
          <h3 className="text-[15px] font-semibold text-slate-900">
            RFM Scoring & Tie-Handling Methodology
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Scope & Reference Date:</strong> Computed exclusively at <span className="font-mono">customer_unique_id</span> grain over delivered orders with valid purchase timestamps. Recency is measured in whole days from each customer’s latest purchase to <span className="font-mono font-medium">{customerIntelligence.referenceDate}</span>.
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Scoring & Ties:</strong> <strong>Recency (R)</strong> and <strong>Monetary (M)</strong> use deterministic midpoint-rank quintiles <span className="font-mono">(firstIdx + lastIdx) / (2 * (N - 1))</span> so tied values receive identical scores. <strong>Frequency (F)</strong> uses discrete order-count tiers (1→1, 2→3, 3→4, 4+→5). Segments assign deterministically: Champions (R≥4, F≥3, M≥4) · Loyal Customers (F≥3, R≥2) · New Customers (R≥4, F=1, M&lt;4) · Potential Loyalists (R≥3, F≥2 or M≥3) · At Risk (R≤2, F≥2 or M≥4) · Hibernating (remaining).
          </p>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">Customer Spend Concentration</h3>
            <p className="text-xs text-slate-500">Pareto share of delivered Item Sales</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              <div className="text-slate-500 font-sans">Top 1% Customers</div>
              <div className="text-base font-semibold text-slate-900 mt-0.5">
                {formatPct(customerIntelligence.concentration.top1PctShare)}
              </div>
            </div>
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              <div className="text-slate-500 font-sans">Top 5% Customers</div>
              <div className="text-base font-semibold text-slate-900 mt-0.5">
                {formatPct(customerIntelligence.concentration.top5PctShare)}
              </div>
            </div>
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              <div className="text-slate-500 font-sans">Top 10% Customers</div>
              <div className="text-base font-semibold text-slate-900 mt-0.5">
                {formatPct(customerIntelligence.concentration.top10PctShare)}
              </div>
            </div>
            <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
              <div className="text-slate-500 font-sans">Top 20% Customers</div>
              <div className="text-base font-semibold text-slate-900 mt-0.5">
                {formatPct(customerIntelligence.concentration.top20PctShare)}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* RFM Segments + Purchase Frequency */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="RFM Segment Distribution"
          subtitle="Unique delivered customers across the 6 behavioral segments"
          exportName="rfm-segments"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={customerIntelligence.rfmSegments}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                type="category"
                dataKey="segment"
                width={126}
                tick={{ fontSize: 11, fill: '#334155' }}
              />
              <Tooltip
                formatter={(val) => [formatInt(Number(val)), 'Customers']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="customers" fill="#1e3a5f" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Repeat Purchase Frequency Distribution"
          subtitle="Unique delivered customers grouped by total completed order count"
          exportName="purchase-frequency"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={customerIntelligence.frequencyDistribution}
              margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={48} />
              <Tooltip
                formatter={(val) => [formatInt(Number(val)), 'Unique Customers']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="customers" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* New vs Returning Trend + Weighted Retention Curve */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="New vs Returning Customers by Month"
          subtitle="Monthly active customers split by first-time vs prior-period buyers"
          exportName="new-vs-returning-customers"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={analytics.monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={48} />
              <Tooltip
                formatter={(val, name) => [formatInt(Number(val)), String(name)]}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area
                type="monotone"
                dataKey="newCustomers"
                name="New Buyers"
                stackId="1"
                stroke="#1e3a5f"
                fill="#1e3a5f"
                fillOpacity={0.2}
              />
              <Area
                type="monotone"
                dataKey="returningCustomers"
                name="Returning Buyers"
                stackId="1"
                stroke="#16a34a"
                fill="#16a34a"
                fillOpacity={0.35}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Customer Retention Trend (M+0 to M+11)"
          subtitle="Cohort-size weighted average retention % across observable cohorts"
          exportName="customer-retention-curve"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={customerIntelligence.cohortRetentionCurve}
              margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="monthOffset" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#64748b' }} width={46} />
              <Tooltip
                formatter={(val) => [formatPct(Number(val), 2), 'Weighted Avg Retention']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Line
                type="monotone"
                dataKey="avgRetentionPct"
                stroke="#2563eb"
                strokeWidth={2}
                dot={{ r: 3, fill: '#2563eb' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* New vs Returning Comparison Table + RFM Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-[15px] font-semibold text-slate-900">New vs Returning Customer Comparison</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Commercial contribution comparison across first-time and repeat delivered customers
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-2.5 font-medium">Cohort Group</th>
                <th className="px-4 py-2.5 font-medium text-right">Customers</th>
                <th className="px-4 py-2.5 font-medium text-right">Customer Share</th>
                <th className="px-4 py-2.5 font-medium text-right">Delivered Orders</th>
                <th className="px-4 py-2.5 font-medium text-right">Total Item Sales</th>
                <th className="px-4 py-2.5 font-medium text-right">Sales Share</th>
                <th className="px-4 py-2.5 font-medium text-right">Avg Spend / Customer</th>
                <th className="px-4 py-2.5 font-medium text-right">Avg Order Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {customerIntelligence.newVsReturningComparison.map((row) => (
                <tr key={row.group} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-sans font-semibold text-slate-900">{row.group}</td>
                  <td className="px-4 py-2.5 text-right">{formatInt(row.customers)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-600">{formatPct(row.customerSharePct)}</td>
                  <td className="px-4 py-2.5 text-right">{formatInt(row.orders)}</td>
                  <td className="px-4 py-2.5 text-right font-medium text-slate-900">
                    {formatBRL(row.totalItemSales)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-600">{formatPct(row.salesSharePct)}</td>
                  <td className="px-4 py-2.5 text-right">{formatBRL(row.avgSpendPerCustomer)}</td>
                  <td className="px-4 py-2.5 text-right">{formatBRL(row.avgOrderValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* RFM Segment Summary Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-[15px] font-semibold text-slate-900">RFM Segment Performance Matrix</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Behavioral averages and cumulative item-sales contribution per segment
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-2.5 font-medium">Segment</th>
                <th className="px-4 py-2.5 font-medium text-right">Customers</th>
                <th className="px-4 py-2.5 font-medium text-right">Share</th>
                <th className="px-4 py-2.5 font-medium text-right">Avg Recency (Days)</th>
                <th className="px-4 py-2.5 font-medium text-right">Avg Orders</th>
                <th className="px-4 py-2.5 font-medium text-right">Avg Observed Spend</th>
                <th className="px-4 py-2.5 font-medium text-right">Total Item Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {customerIntelligence.rfmSegments.map((seg) => (
                <tr key={seg.segment} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-sans font-semibold text-slate-900">{seg.segment}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatInt(seg.customers)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-600">{formatPct(seg.share)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{seg.avgRecencyDays}d</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{seg.avgFrequency.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatBRL(seg.avgMonetary)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-900 font-medium">
                    {formatBRL(seg.totalMonetary)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Monthly Cohort Retention Heatmap */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-[15px] font-semibold text-slate-900">Monthly Cohort Retention Heatmap</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            <strong>Cohort Month:</strong> month of a customer’s first delivered order · <strong>Retention Month (M+k):</strong> percentage of that cohort completing a delivered order k months later. Unobserved future offsets show "—".
          </p>
        </div>
        <div className="overflow-x-auto p-4">
          {customerIntelligence.cohorts.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">No cohort data available in current filter scope.</div>
          ) : (
            <table className="w-full text-center border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="text-slate-500 border-b border-slate-200">
                  <th className="py-2 px-3 text-left font-sans font-medium">Cohort Month</th>
                  <th className="py-2 px-3 text-right font-sans font-medium">Cohort Size</th>
                  {Array.from({ length: 12 }).map((_, i) => (
                    <th key={i} className="py-2 px-2 font-medium">
                      M+{i}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customerIntelligence.cohorts.map((coh) => (
                  <tr key={coh.cohortMonth}>
                    <td className="py-2 px-3 text-left font-medium text-slate-800 whitespace-nowrap">
                      {coh.cohortMonth}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-600">{formatInt(coh.cohortSize)}</td>
                    {coh.retentionByMonth.map((pct, idx) => (
                      <td key={idx} className="p-1">
                        <div
                          className={`py-1.5 px-1 rounded text-[11px] font-medium ${getHeatColor(pct)}`}
                        >
                          {pct === null ? '—' : `${pct.toFixed(1)}%`}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Customer Geographic & Top Customers Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">Customers by State</h3>
            <p className="text-xs text-slate-500 mt-0.5">Unique customer distribution</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-2.5 font-medium">State</th>
                  <th className="px-4 py-2.5 font-medium text-right">Customers</th>
                  <th className="px-4 py-2.5 font-medium text-right">Item Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {analytics.regionalStats.slice(0, 10).map((r) => (
                  <tr key={r.state} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-sans font-semibold text-slate-900">{r.state}</td>
                    <td className="px-4 py-2 text-right text-slate-700">{formatInt(r.uniqueCustomers)}</td>
                    <td className="px-4 py-2 text-right text-slate-900">{formatBRL(r.itemSales)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">Top Customers by Observed Item Spend</h3>
            <p className="text-xs text-slate-500 mt-0.5">Highest-spend unique customers in filtered scope</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-2.5 font-medium">Customer Unique ID</th>
                  <th className="px-4 py-2.5 font-medium">State</th>
                  <th className="px-4 py-2.5 font-medium">Segment</th>
                  <th className="px-4 py-2.5 font-medium text-right">RFM</th>
                  <th className="px-4 py-2.5 font-medium text-right">Orders</th>
                  <th className="px-4 py-2.5 font-medium text-right">Recency</th>
                  <th className="px-4 py-2.5 font-medium text-right">Observed Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {customerIntelligence.topCustomers.slice(0, 10).map((c) => (
                  <tr key={c.customerUniqueId} className="hover:bg-slate-50">
                    <td className="px-4 py-2 text-slate-700 max-w-[140px] truncate">{c.customerUniqueId}</td>
                    <td className="px-4 py-2 font-sans text-slate-700">{c.state}</td>
                    <td className="px-4 py-2 font-sans font-medium text-slate-900">{c.segment}</td>
                    <td className="px-4 py-2 text-right text-slate-600">{c.rfmCode}</td>
                    <td className="px-4 py-2 text-right text-slate-700">{c.frequency}</td>
                    <td className="px-4 py-2 text-right text-slate-600">{c.recencyDays}d</td>
                    <td className="px-4 py-2 text-right font-medium text-slate-900">{formatBRL(c.monetary)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

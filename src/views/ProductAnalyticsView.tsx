import { useMemo, useState } from 'react';
import { ArrowUpDown, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { formatBRL, formatInt, formatPct, formatScore } from '../utils/formatters';

interface ProductAnalyticsViewProps {
  analytics: ComputedAnalytics;
}

type SortField =
  | 'category'
  | 'unitsSold'
  | 'itemSales'
  | 'shareOfSales'
  | 'momGrowthPct'
  | 'avgItemPrice'
  | 'freightRatio'
  | 'avgReviewScore';

const LINE_COLORS = ['#1e3a5f', '#2563eb', '#16a34a', '#d97706', '#64748b'];

export function ProductAnalyticsView({ analytics }: ProductAnalyticsViewProps) {
  const { categoryStats, categoryMonthlyTrends } = analytics;
  const [sortField, setSortField] = useState<SortField>('itemSales');
  const [sortAsc, setSortAsc] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [compareA, setCompareA] = useState<string>(categoryStats[0]?.category ?? '');
  const [compareB, setCompareB] = useState<string>(categoryStats[1]?.category ?? '');

  const filteredAndSorted = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? categoryStats.filter(
          (c) => c.category.toLowerCase().includes(q) || c.ptName.toLowerCase().includes(q)
        )
      : categoryStats;

    return [...list].sort((a, b) => {
      const av = a[sortField] ?? -999999;
      const bv = b[sortField] ?? -999999;
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
  }, [categoryStats, searchTerm, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortAsc(!sortAsc);
    else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const catA = categoryStats.find((c) => c.category === compareA) ?? categoryStats[0];
  const catB = categoryStats.find((c) => c.category === compareB) ?? categoryStats[1];

  const top5 = categoryStats.slice(0, 5);
  const bottom5 = [...categoryStats].reverse().slice(0, 5);
  const momMovers = useMemo(
    () =>
      categoryStats
        .filter((c) => c.momGrowthPct !== null && c.priorMonthSales > 0)
        .sort((a, b) => Math.abs(b.momGrowthPct ?? 0) - Math.abs(a.momGrowthPct ?? 0))
        .slice(0, 10),
    [categoryStats]
  );

  const overallAvgPrice =
    analytics.kpis.totalItemsSold > 0
      ? analytics.kpis.totalItemSales / analytics.kpis.totalItemsSold
      : 0;
  const overallFreightRatio =
    analytics.kpis.totalItemSales > 0
      ? (analytics.kpis.totalFreightValue / analytics.kpis.totalItemSales) * 100
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Product & Category Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Category gross item sales contribution, month-over-month momentum, pricing, freight intensity, and review ratings. Product profitability is omitted because COGS is unavailable.
          </p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Active Categories"
          value={formatInt(categoryStats.length)}
          subtext={top5[0] ? `Top: ${top5[0].category} (${formatPct(top5[0].shareOfSales)})` : undefined}
          definition="Number of distinct product categories with at least one sold item in eligible filtered orders."
        />
        <KpiCard
          label="Products Sold (Units)"
          value={formatInt(analytics.kpis.totalItemsSold)}
          definition="Total order-item line units sold across eligible orders."
        />
        <KpiCard
          label="Average Item Price"
          value={formatBRL(overallAvgPrice)}
          definition="Total Item Sales divided by total units sold."
        />
        <KpiCard
          label="Freight-to-Price Ratio"
          value={formatPct(overallFreightRatio)}
          definition="Total Freight Value divided by Total Item Sales, measuring shipping cost relative to item value."
        />
      </div>

      {/* Category Trends Over Time & MoM Growth */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Top 5 Category Sales Trends Over Time"
          subtitle="Monthly item sales trajectories for leading categories"
          exportName="category-trends"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={categoryMonthlyTrends.rows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                tickFormatter={(v) => `R$${Math.round(v / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={56}
              />
              <Tooltip
                formatter={(val, name) => [formatBRL(Number(val)), String(name)]}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {categoryMonthlyTrends.topCategories.map((cat, idx) => (
                <Line
                  key={cat}
                  type="monotone"
                  dataKey={cat}
                  stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Category Month-over-Month Growth / Decline"
          subtitle={
            categoryMonthlyTrends.latestMonth && categoryMonthlyTrends.priorMonth
              ? `${categoryMonthlyTrends.latestMonth} vs ${categoryMonthlyTrends.priorMonth} (% change in Item Sales)`
              : 'Requires at least two months in active filter scope'
          }
          exportName="category-mom-growth"
        >
          {momMovers.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Select a date range spanning at least 2 months to compute MoM category growth.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={momMovers}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                />
                <YAxis type="category" dataKey="category" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip
                  formatter={(val) => [
                    `${Number(val) > 0 ? '+' : ''}${Number(val).toFixed(1)}%`,
                    'MoM Sales Change',
                  ]}
                  contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
                />
                <Bar dataKey="momGrowthPct" radius={[0, 4, 4, 0]}>
                  {momMovers.map((entry) => (
                    <Cell
                      key={entry.category}
                      fill={(entry.momGrowthPct ?? 0) >= 0 ? '#16a34a' : '#dc2626'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Freight Ratio + Category Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Freight-to-Item-Price Ratio (Top 10 Categories)"
          subtitle="Shipping charge as % of item price"
          exportName="category-freight-ratio"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={categoryStats.slice(0, 10)}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis type="category" dataKey="category" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
              <Tooltip
                formatter={(val) => [formatPct(Number(val)), 'Freight / Item Price']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="freightRatio" fill="#475569" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {catA && catB && (
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-semibold text-slate-900">Category Comparison</h3>
                <p className="text-xs text-slate-500">Side-by-side unit economics & SLA</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="Category A"
                  value={catA.category}
                  onChange={(e) => setCompareA(e.target.value)}
                  className="border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800 max-w-[145px]"
                >
                  {categoryStats.map((c) => (
                    <option key={c.category} value={c.category}>
                      {c.category}
                    </option>
                  ))}
                </select>
                <span className="text-slate-400">vs</span>
                <select
                  aria-label="Category B"
                  value={catB.category}
                  onChange={(e) => setCompareB(e.target.value)}
                  className="border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800 max-w-[145px]"
                >
                  {categoryStats.map((c) => (
                    <option key={c.category} value={c.category}>
                      {c.category}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="px-3 py-2 font-medium">Metric</th>
                    <th className="px-3 py-2 font-medium text-right">{catA.category}</th>
                    <th className="px-3 py-2 font-medium text-right">{catB.category}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr>
                    <td className="px-3 py-2 font-sans text-slate-700">Item Sales (Share)</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900">
                      {formatBRL(catA.itemSales)} ({formatPct(catA.shareOfSales)})
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900">
                      {formatBRL(catB.itemSales)} ({formatPct(catB.shareOfSales)})
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans text-slate-700">Units Sold</td>
                    <td className="px-3 py-2 text-right">{formatInt(catA.unitsSold)}</td>
                    <td className="px-3 py-2 text-right">{formatInt(catB.unitsSold)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans text-slate-700">Average Item Price</td>
                    <td className="px-3 py-2 text-right">{formatBRL(catA.avgItemPrice)}</td>
                    <td className="px-3 py-2 text-right">{formatBRL(catB.avgItemPrice)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans text-slate-700">Freight-to-Price Ratio</td>
                    <td className="px-3 py-2 text-right">{formatPct(catA.freightRatio)}</td>
                    <td className="px-3 py-2 text-right">{formatPct(catB.freightRatio)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans text-slate-700">Average Review Score</td>
                    <td className="px-3 py-2 text-right">{formatScore(catA.avgReviewScore)}</td>
                    <td className="px-3 py-2 text-right">{formatScore(catB.avgReviewScore)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans text-slate-700">On-Time Delivery Rate</td>
                    <td className="px-3 py-2 text-right">
                      {catA.onTimeRate !== null ? formatPct(catA.onTimeRate) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {catB.onTimeRate !== null ? formatPct(catB.onTimeRate) : '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Top vs Low Performing Highlight Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Top 5 Categories by Item Sales</h3>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {top5.map((c) => (
              <div key={c.category} className="px-5 py-2.5 flex items-center justify-between">
                <span className="font-medium text-slate-900">{c.category}</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {formatBRL(c.itemSales)} ({formatPct(c.shareOfSales)}) · {formatInt(c.unitsSold)} units
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Lowest-Volume Categories in Scope</h3>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {bottom5.map((c) => (
              <div key={c.category} className="px-5 py-2.5 flex items-center justify-between">
                <span className="font-medium text-slate-900">{c.category}</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {formatBRL(c.itemSales)} ({formatPct(c.shareOfSales)}) · {formatInt(c.unitsSold)} units
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Full Searchable & Sortable Category Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">
              All Product Categories ({formatInt(filteredAndSorted.length)})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any column header to sort · MoM compares {categoryMonthlyTrends.latestMonth || 'latest'} vs {categoryMonthlyTrends.priorMonth || 'prior'}
            </p>
          </div>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search category..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#1e3a5f]"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-2.5 font-medium">
                  <button type="button" onClick={() => toggleSort('category')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Category <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium text-right">
                  <button type="button" onClick={() => toggleSort('unitsSold')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Units Sold <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium text-right">
                  <button type="button" onClick={() => toggleSort('itemSales')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Item Sales <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium text-right">
                  <button type="button" onClick={() => toggleSort('shareOfSales')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Sales Share <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium text-right">
                  <button type="button" onClick={() => toggleSort('momGrowthPct')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    MoM % <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium text-right">
                  <button type="button" onClick={() => toggleSort('avgItemPrice')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Avg Price <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium text-right">
                  <button type="button" onClick={() => toggleSort('freightRatio')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Freight % <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-2.5 font-medium text-right">
                  <button type="button" onClick={() => toggleSort('avgReviewScore')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    Review Score <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {filteredAndSorted.map((c) => (
                <tr key={c.category} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-sans font-medium text-slate-900">{c.category}</td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatInt(c.unitsSold)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-900 font-medium">{formatBRL(c.itemSales)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-600">{formatPct(c.shareOfSales)}</td>
                  <td
                    className={`px-4 py-2.5 text-right font-medium ${
                      c.momGrowthPct === null
                        ? 'text-slate-400'
                        : c.momGrowthPct >= 0
                          ? 'text-emerald-700'
                          : 'text-red-700'
                    }`}
                  >
                    {c.momGrowthPct === null
                      ? '—'
                      : `${c.momGrowthPct > 0 ? '+' : ''}${c.momGrowthPct.toFixed(1)}%`}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatBRL(c.avgItemPrice)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-600">{formatPct(c.freightRatio)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-800">{formatScore(c.avgReviewScore)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

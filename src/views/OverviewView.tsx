import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { KpiCard } from '../components/KpiCard';
import type { ComputedAnalytics, GlobalFilters } from '../engine/types';
import { formatBRL, formatInt, formatPct, formatScore } from '../utils/formatters';

interface OverviewViewProps {
  analytics: ComputedAnalytics;
  filters: GlobalFilters;
  onUpdateFilters: (next: GlobalFilters) => void;
}

const NAVY = '#1e3a5f';
const BLUE = '#2563eb';
const SLATE = '#64748b';
const EMERALD = '#16a34a';

export function OverviewView({ analytics, filters, onUpdateFilters }: OverviewViewProps) {
  const { kpis } = analytics;
  const topCategories = analytics.categoryStats.slice(0, 8);
  const topStates = analytics.regionalStats.slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Page Header & Analytical Scope Note */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Executive Overview</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {analytics.datasetSource === 'demo'
              ? 'Synthetic Demo Mode (Olist Schema)'
              : 'Uploaded Dataset'}
            {' · '}
            Showing {formatInt(kpis.totalOrders)} total orders ({formatInt(kpis.eligibleOrders)} eligible,{' '}
            {formatInt(kpis.canceledOrUnavailableOrders)} canceled/unavailable excluded from sales)
          </p>
        </div>
        <div className="text-xs text-slate-500 max-w-md text-right">
          Item Sales reflects gross order-item price excluding freight; profit margins are omitted because cost of goods is unavailable in Olist data.
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Orders"
          value={formatInt(kpis.totalOrders)}
          subtext={`${formatInt(kpis.eligibleOrders)} eligible · ${formatInt(kpis.canceledOrUnavailableOrders)} canceled/unavail`}
          definition="Distinct order_id count matching active filters. Canceled and unavailable orders are tracked separately and excluded from Item Sales."
        />
        <KpiCard
          label="Total Item Sales"
          value={formatBRL(kpis.totalItemSales, true)}
          subtext={`${formatInt(kpis.totalItemsSold)} items sold across eligible orders`}
          definition="Sum of order_item.price across eligible (non-canceled, non-unavailable) orders. This is gross item merchandise value, not net company revenue or profit."
        />
        <KpiCard
          label="Total Freight Value"
          value={formatBRL(kpis.totalFreightValue, true)}
          subtext={
            kpis.totalItemSales > 0
              ? `${((kpis.totalFreightValue / kpis.totalItemSales) * 100).toFixed(1)}% of item sales`
              : 'No sales in scope'
          }
          definition="Sum of order_item.freight_value across eligible orders, aggregated at item grain to prevent join multiplication."
        />
        <KpiCard
          label="Average Order Value"
          value={formatBRL(kpis.averageOrderValue)}
          subtext={`Across ${formatInt(kpis.eligibleOrders)} eligible orders`}
          definition="Total Item Sales divided by the number of eligible orders (excluding canceled and unavailable statuses unless explicitly filtered)."
        />
        <KpiCard
          label="Unique Customers"
          value={formatInt(kpis.uniqueCustomers)}
          subtext={`${formatInt(kpis.deliveredCustomerCount)} with delivered orders`}
          definition="Distinct customer_unique_id count. Uses customer_unique_id rather than order-level customer_id to accurately consolidate repeat shoppers."
        />
        <KpiCard
          label="Repeat Customer Rate"
          value={formatPct(kpis.repeatCustomerRate)}
          subtext={`${formatInt(kpis.repeatCustomerCount)} repeat buyers (>1 delivered order)`}
          definition="Percentage of unique customers with more than one distinct delivered order divided by unique customers with at least one delivered order."
        />
        <KpiCard
          label="Average Review Score"
          value={`${formatScore(kpis.averageReviewScore)} / 5.0`}
          subtext={`Based on ${formatInt(kpis.reviewCount)} review records`}
          tone={kpis.averageReviewScore >= 4.0 ? 'positive' : kpis.averageReviewScore >= 3.3 ? 'warning' : 'danger'}
          definition="Mean review_score (1 to 5 scale) across available order_reviews records linked to filtered orders."
        />
        <KpiCard
          label="On-Time Delivery Rate"
          value={formatPct(kpis.onTimeDeliveryRate)}
          subtext={`${formatPct(kpis.lateDeliveryRate)} late · ${formatInt(kpis.deliveredWithBothTimestamps)} measured`}
          tone={kpis.onTimeDeliveryRate >= 90 ? 'positive' : kpis.onTimeDeliveryRate >= 80 ? 'warning' : 'danger'}
          definition="Share of delivered orders where actual customer delivery timestamp is on or before the estimated delivery timestamp, among orders with both timestamps."
        />
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Monthly Item Sales Trend"
          subtitle="Gross order-item price per month (BRL, eligible orders)"
          exportName="monthly-item-sales"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={analytics.monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={NAVY} stopOpacity={0.16} />
                  <stop offset="95%" stopColor={NAVY} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                tickFormatter={(v) => `R$${Math.round(v / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={64}
              />
              <Tooltip
                formatter={(val) => [formatBRL(Number(val)), 'Item Sales']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Area
                type="monotone"
                dataKey="itemSales"
                stroke={NAVY}
                strokeWidth={2}
                fill="url(#salesFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Monthly Order Volume"
          subtitle="Total distinct orders vs eligible orders by purchase month"
          exportName="monthly-order-volume"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={48} />
              <Tooltip
                formatter={(val, name) => [
                  formatInt(Number(val)),
                  name === 'eligibleOrders' ? 'Eligible Orders' : 'All Orders',
                ]}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="orders" name="All Orders" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
              <Bar dataKey="eligibleOrders" name="Eligible Orders" fill={BLUE} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Sales by Product Category (Top 8)"
          subtitle="Click a bar to filter the dashboard by category"
          exportName="sales-by-category"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={topCategories}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(v) => `R$${Math.round(v / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
              />
              <YAxis
                type="category"
                dataKey="category"
                width={138}
                tick={{ fontSize: 11, fill: '#334155' }}
              />
              <Tooltip
                formatter={(val) => [formatBRL(Number(val)), 'Item Sales']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar
                dataKey="itemSales"
                radius={[0, 4, 4, 0]}
                className="cursor-pointer"
                onClick={(_data, index) => {
                  const cat = topCategories[index]?.category ?? '';
                  if (!cat) return;
                  onUpdateFilters({
                    ...filters,
                    category: filters.category === cat ? '' : cat,
                  });
                }}
              >
                {topCategories.map((entry) => (
                  <Cell
                    key={entry.category}
                    fill={filters.category === entry.category ? BLUE : NAVY}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Geographic Distribution (Top 10 States)"
          subtitle="Item Sales by customer state — click a bar to filter by state"
          exportName="geographic-sales"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topStates} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="state" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis
                tickFormatter={(v) => `R$${Math.round(v / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={60}
              />
              <Tooltip
                formatter={(val) => [formatBRL(Number(val)), 'Item Sales']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar
                dataKey="itemSales"
                radius={[4, 4, 0, 0]}
                className="cursor-pointer"
                onClick={(_data, index) => {
                  const st = topStates[index]?.state ?? '';
                  if (!st) return;
                  onUpdateFilters({
                    ...filters,
                    state: filters.state === st ? '' : st,
                  });
                }}
              >
                {topStates.map((entry) => (
                  <Cell key={entry.state} fill={filters.state === entry.state ? BLUE : '#334155'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Bottom Row: Orders by Status + Customer Repeat-Purchase Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Orders by Status"
          subtitle="Lifecycle distribution across all orders in current scope"
          exportName="orders-by-status"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analytics.ordersByStatus}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                type="category"
                dataKey="status"
                width={100}
                tick={{ fontSize: 11, fill: '#334155' }}
              />
              <Tooltip
                formatter={(val) => [formatInt(Number(val)), 'Orders']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="count" fill={SLATE} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Customer Repeat-Purchase Trend"
          subtitle="Share of monthly active customers who purchased in an earlier month (%)"
          exportName="repeat-purchase-trend"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={analytics.monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={48}
              />
              <Tooltip
                formatter={(val) => [formatPct(Number(val)), 'Repeat Customer Share']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Line
                type="monotone"
                dataKey="repeatRate"
                stroke={EMERALD}
                strokeWidth={2}
                dot={{ r: 3, fill: EMERALD }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}

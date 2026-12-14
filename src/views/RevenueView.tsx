import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { KpiCard } from '../components/KpiCard';
import type { ComputedAnalytics } from '../engine/types';
import { formatBRL, formatInt, formatPct } from '../utils/formatters';

interface RevenueViewProps {
  analytics: ComputedAnalytics;
}

export function RevenueView({ analytics }: RevenueViewProps) {
  const { kpis } = analytics;
  const freightRatio =
    kpis.totalItemSales > 0 ? (kpis.totalFreightValue / kpis.totalItemSales) * 100 : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Revenue & Sales Analytics</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Order-item gross sales, freight economics, payment settlement mix, and installment behavior. Aggregated independently to prevent 1-to-N join multiplication.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Total Item Sales"
          value={formatBRL(kpis.totalItemSales, true)}
          subtext={`${formatInt(kpis.eligibleOrders)} eligible orders`}
          definition="Sum of order_item.price for eligible orders. Excludes freight and canceled/unavailable orders."
        />
        <KpiCard
          label="Total Freight Value"
          value={formatBRL(kpis.totalFreightValue, true)}
          subtext={`${formatPct(freightRatio)} of item sales`}
          definition="Sum of order_item.freight_value across eligible orders."
        />
        <KpiCard
          label="Settled Payment Value"
          value={formatBRL(kpis.totalPaymentValue, true)}
          subtext="Item sales + freight settled"
          definition="Sum of order_payments.payment_value aggregated independently at order grain for eligible orders."
        />
        <KpiCard
          label="Average Order Value"
          value={formatBRL(kpis.averageOrderValue)}
          subtext="Item sales / eligible orders"
          definition="Mean item sales per eligible order."
        />
        <KpiCard
          label="Freight-to-Sales Ratio"
          value={formatPct(freightRatio)}
          subtext="Shipping cost intensity"
          definition="Total Freight Value divided by Total Item Sales."
        />
      </div>

      {/* Monthly Item Sales & Freight + Order Value Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Monthly Item Sales & Freight Value"
          subtitle="Item price sales (bars) vs freight value and AOV trend"
          exportName="revenue-monthly-sales-freight"
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={analytics.monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                yAxisId="left"
                tickFormatter={(v) => `R$${Math.round(v / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={60}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tickFormatter={(v) => `R$${Math.round(v)}`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={52}
              />
              <Tooltip
                formatter={(val, name) => [formatBRL(Number(val)), String(name)]}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar yAxisId="left" dataKey="itemSales" name="Item Sales" fill="#1e3a5f" radius={[3, 3, 0, 0]} />
              <Bar yAxisId="left" dataKey="freightValue" name="Freight" fill="#94a3b8" radius={[3, 3, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="aov"
                name="Avg Order Value"
                stroke="#2563eb"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Order-Level Sales Distribution"
          subtitle="Number of eligible orders across item-sales brackets"
          exportName="order-value-distribution"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.orderValueDistribution} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={48} />
              <Tooltip
                formatter={(val) => [formatInt(Number(val)), 'Orders']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="count" name="Orders" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Payment Methods & Payment Installments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Payment Methods Breakdown"
          subtitle="Payment value settled by payment type (BRL)"
          exportName="payment-methods"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analytics.paymentMethods}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(v) => `R$${Math.round(v / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
              />
              <YAxis
                type="category"
                dataKey="paymentType"
                width={96}
                tick={{ fontSize: 11, fill: '#334155' }}
              />
              <Tooltip
                formatter={(val) => [formatBRL(Number(val)), 'Payment Value']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="totalValue" fill="#0f2942" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Payment Installments Distribution"
          subtitle="Transaction count and average payment value by installment plan"
          exportName="payment-installments"
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={analytics.paymentInstallments} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="installments" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} width={46} />
              <YAxis
                yAxisId="right"
                orientation="right"
                tickFormatter={(v) => `R$${Math.round(v)}`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                width={52}
              />
              <Tooltip
                formatter={(val, name) => [
                  name === 'Avg Ticket' ? formatBRL(Number(val)) : formatInt(Number(val)),
                  String(name),
                ]}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar yAxisId="left" dataKey="count" name="Transactions" fill="#475569" radius={[3, 3, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="avgTicket"
                name="Avg Ticket"
                stroke="#16a34a"
                strokeWidth={2}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Regional & Category Contribution Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">Regional Sales & Freight Economics</h3>
            <p className="text-xs text-slate-500 mt-0.5">Top states ranked by Item Sales</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-2.5 font-medium">State</th>
                  <th className="px-4 py-2.5 font-medium text-right">Orders</th>
                  <th className="px-4 py-2.5 font-medium text-right">Item Sales</th>
                  <th className="px-4 py-2.5 font-medium text-right">Freight</th>
                  <th className="px-4 py-2.5 font-medium text-right">Freight %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {analytics.regionalStats.slice(0, 12).map((row) => (
                  <tr key={row.state} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-sans font-semibold text-slate-900">{row.state}</td>
                    <td className="px-4 py-2.5 text-right text-slate-700">{formatInt(row.orders)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">{formatBRL(row.itemSales)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-600">{formatBRL(row.freightValue)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-600">{formatPct(row.avgFreightRatio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">Product Category Contribution</h3>
            <p className="text-xs text-slate-500 mt-0.5">Top categories by share of total Item Sales</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 font-medium text-right">Units</th>
                  <th className="px-4 py-2.5 font-medium text-right">Item Sales</th>
                  <th className="px-4 py-2.5 font-medium text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {analytics.categoryStats.slice(0, 12).map((row) => (
                  <tr key={row.category} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-sans font-medium text-slate-900 truncate max-w-[180px]">
                      {row.category}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-700">{formatInt(row.unitsSold)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-900">{formatBRL(row.itemSales)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-600">{formatPct(row.shareOfSales)}</td>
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

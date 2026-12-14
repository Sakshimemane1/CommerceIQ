import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { KpiCard } from '../components/KpiCard';
import type { ComputedAnalytics } from '../engine/types';
import { formatInt, formatPct } from '../utils/formatters';

interface DeliveryOperationsViewProps {
  analytics: ComputedAnalytics;
}

export function DeliveryOperationsView({ analytics }: DeliveryOperationsViewProps) {
  const { deliveryOperations } = analytics;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Delivery & Logistics Operations</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Actual vs estimated delivery SLA performance. Orders missing delivery timestamps ({formatInt(deliveryOperations.deliveredMissingTimestamps)}) and canceled/unavailable orders ({formatInt(deliveryOperations.canceledOrUnavailableCount)}) are tracked separately.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Avg Actual Delivery"
          value={
            deliveryOperations.avgDeliveryDays !== null
              ? `${deliveryOperations.avgDeliveryDays} days`
              : '—'
          }
          subtext={`Est. promise: ${deliveryOperations.avgEstimatedDays ?? '—'} days`}
          definition="Mean calendar days between order_purchase_timestamp and order_delivered_customer_date for delivered orders."
        />
        <KpiCard
          label="Avg Days vs Estimate"
          value={
            deliveryOperations.avgDaysVsEstimate !== null
              ? `${deliveryOperations.avgDaysVsEstimate > 0 ? '+' : ''}${deliveryOperations.avgDaysVsEstimate} days`
              : '—'
          }
          subtext="Negative indicates ahead of estimate"
          tone={
            deliveryOperations.avgDaysVsEstimate !== null && deliveryOperations.avgDaysVsEstimate <= 0
              ? 'positive'
              : 'warning'
          }
          definition="Mean difference (actual delivery minus estimated delivery). Negative values mean deliveries arrived earlier than promised."
        />
        <KpiCard
          label="On-Time Delivery Rate"
          value={formatPct(deliveryOperations.onTimeDeliveryRate)}
          subtext={`${formatInt(deliveryOperations.onTimeOrderCount)} orders on time`}
          tone={deliveryOperations.onTimeDeliveryRate >= 90 ? 'positive' : 'warning'}
          definition="Delivered orders where actual delivery timestamp <= estimated delivery timestamp, divided by delivered orders with both timestamps."
        />
        <KpiCard
          label="Late Delivery Rate"
          value={formatPct(deliveryOperations.lateDeliveryRate)}
          subtext={`${formatInt(deliveryOperations.lateOrderCount)} late deliveries`}
          tone={deliveryOperations.lateDeliveryRate > 12 ? 'danger' : 'neutral'}
          definition="Delivered orders where actual delivery timestamp > estimated delivery timestamp, divided by delivered orders with both timestamps."
        />
        <KpiCard
          label="Excluded / Missing TS"
          value={formatInt(
            deliveryOperations.deliveredMissingTimestamps +
              deliveryOperations.canceledOrUnavailableCount
          )}
          subtext={`${formatInt(deliveryOperations.deliveredMissingTimestamps)} missing TS · ${formatInt(deliveryOperations.canceledOrUnavailableCount)} canceled`}
          definition="Orders excluded from SLA delay calculations due to missing customer delivery timestamps or canceled/unavailable status."
        />
      </div>

      {/* Delay Distribution & State Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard
          title="Delivery Delay Distribution"
          subtitle="Actual delivery timestamp minus estimated delivery date"
          exportName="delivery-delay-distribution"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={deliveryOperations.delayDistribution} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={48} />
              <Tooltip
                formatter={(val) => [formatInt(Number(val)), 'Delivered Orders']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {deliveryOperations.delayDistribution.map((entry) => (
                  <Cell key={entry.bucket} fill={entry.isLate ? '#dc2626' : '#16a34a'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Delivery Performance by State (Avg Days)"
          subtitle="Average transit days from purchase to customer delivery"
          exportName="delivery-by-state"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analytics.regionalStats.filter((r) => r.avgDeliveryDays !== null).slice(0, 12)}
              margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="state" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={42} unit="d" />
              <Tooltip
                formatter={(val) => [`${val} days`, 'Avg Delivery Time']}
                contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#cbd5e1' }}
              />
              <Bar dataKey="avgDeliveryDays" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* State & Category SLA Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">SLA Performance by State</h3>
            <p className="text-xs text-slate-500 mt-0.5">Regional delivery speed and on-time compliance</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-2.5 font-medium">State</th>
                  <th className="px-4 py-2.5 font-medium text-right">Orders</th>
                  <th className="px-4 py-2.5 font-medium text-right">Avg Days</th>
                  <th className="px-4 py-2.5 font-medium text-right">On-Time %</th>
                  <th className="px-4 py-2.5 font-medium text-right">Late %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {analytics.regionalStats.slice(0, 12).map((r) => (
                  <tr key={r.state} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-sans font-semibold text-slate-900">{r.state}</td>
                    <td className="px-4 py-2.5 text-right text-slate-700">{formatInt(r.orders)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-700">
                      {r.avgDeliveryDays !== null ? `${r.avgDeliveryDays}d` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-emerald-700">
                      {r.onTimeRate !== null ? formatPct(r.onTimeRate) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-red-700">
                      {r.onTimeRate !== null ? formatPct(100 - r.onTimeRate) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">SLA Performance by Category</h3>
            <p className="text-xs text-slate-500 mt-0.5">Delivery duration and on-time rate across top categories</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="px-4 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 font-medium text-right">Orders</th>
                  <th className="px-4 py-2.5 font-medium text-right">Avg Days</th>
                  <th className="px-4 py-2.5 font-medium text-right">On-Time %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {analytics.categoryStats.slice(0, 12).map((c) => (
                  <tr key={c.category} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-sans font-medium text-slate-900 truncate max-w-[170px]">
                      {c.category}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-700">{formatInt(c.orders)}</td>
                    <td className="px-4 py-2.5 text-right text-slate-700">
                      {c.avgDeliveryDays !== null ? `${c.avgDeliveryDays}d` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-800">
                      {c.onTimeRate !== null ? formatPct(c.onTimeRate) : '—'}
                    </td>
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

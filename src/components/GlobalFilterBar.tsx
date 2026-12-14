import { Filter, RotateCcw } from 'lucide-react';
import type { ComputedAnalytics, GlobalFilters } from '../engine/types';

interface GlobalFilterBarProps {
  filters: GlobalFilters;
  onChange: (next: GlobalFilters) => void;
  onReset: () => void;
  analytics: ComputedAnalytics;
}

export function GlobalFilterBar({
  filters,
  onChange,
  onReset,
  analytics,
}: GlobalFilterBarProps) {
  const activeCount = [
    filters.dateStart,
    filters.dateEnd,
    filters.state,
    filters.category,
    filters.sellerId,
    filters.orderStatus,
    filters.paymentType,
    filters.searchQuery,
  ].filter(Boolean).length;

  const activeLabels: string[] = [];
  if (filters.dateStart || filters.dateEnd) {
    activeLabels.push(`Date: ${filters.dateStart || 'Start'} → ${filters.dateEnd || 'End'}`);
  }
  if (filters.state) activeLabels.push(`State: ${filters.state}`);
  if (filters.category) activeLabels.push(`Category: ${filters.category}`);
  if (filters.sellerId) activeLabels.push(`Seller: ${filters.sellerId}`);
  if (filters.orderStatus) activeLabels.push(`Status: ${filters.orderStatus}`);
  if (filters.paymentType) activeLabels.push(`Payment: ${filters.paymentType}`);
  if (filters.searchQuery) activeLabels.push(`Query: "${filters.searchQuery}"`);

  return (
    <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 no-print">
      <div className="flex flex-wrap items-center gap-2.5">
        <div
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 mr-1 whitespace-nowrap shrink-0"
          title="All analytical views, charts, and CSV exports recompute dynamically from these global filters"
        >
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span>Filters</span>
        </div>

        {/* Mobile/compact date inputs (hidden on md+ where header displays them) */}
        <div className="flex md:hidden items-center gap-1.5 text-xs w-full sm:w-auto">
          <input
            type="date"
            aria-label="Filter start date"
            value={filters.dateStart}
            min={analytics.dateBounds.min}
            max={filters.dateEnd || analytics.dateBounds.max}
            onChange={(e) => onChange({ ...filters, dateStart: e.target.value })}
            className="flex-1 sm:flex-initial border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-700 bg-white focus:outline-none focus:border-[#1e3a5f]"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            aria-label="Filter end date"
            value={filters.dateEnd}
            min={filters.dateStart || analytics.dateBounds.min}
            max={analytics.dateBounds.max}
            onChange={(e) => onChange({ ...filters, dateEnd: e.target.value })}
            className="flex-1 sm:flex-initial border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-700 bg-white focus:outline-none focus:border-[#1e3a5f]"
          />
        </div>

        <select
          aria-label="Filter by state"
          title="Customer Brazilian state (UF)"
          value={filters.state}
          onChange={(e) => onChange({ ...filters, state: e.target.value })}
          className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800 focus:outline-none focus:border-[#1e3a5f]"
        >
          <option value="">All States ({analytics.filterOptions.states.length})</option>
          {analytics.filterOptions.states.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          title="Product category (English translation where mapped)"
          value={filters.category}
          onChange={(e) => onChange({ ...filters, category: e.target.value })}
          className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800 max-w-[190px] focus:outline-none focus:border-[#1e3a5f]"
        >
          <option value="">All Categories ({analytics.filterOptions.categories.length})</option>
          {analytics.filterOptions.categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by seller"
          title="Fulfilling seller_id and seller state"
          value={filters.sellerId}
          onChange={(e) => onChange({ ...filters, sellerId: e.target.value })}
          className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800 max-w-[170px] focus:outline-none focus:border-[#1e3a5f]"
        >
          <option value="">All Sellers ({analytics.filterOptions.sellers.length})</option>
          {analytics.filterOptions.sellers.slice(0, 120).map((slr) => (
            <option key={slr.id} value={slr.id}>
              {slr.id.slice(0, 12)} ({slr.state})
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by order status"
          title="Order lifecycle status (canceled and unavailable orders are excluded from sales KPIs by default)"
          value={filters.orderStatus}
          onChange={(e) => onChange({ ...filters, orderStatus: e.target.value })}
          className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800 focus:outline-none focus:border-[#1e3a5f]"
        >
          <option value="">All Order Statuses</option>
          {analytics.filterOptions.statuses.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by payment type"
          title="Orders containing at least one payment row of the selected type"
          value={filters.paymentType}
          onChange={(e) => onChange({ ...filters, paymentType: e.target.value })}
          className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800 focus:outline-none focus:border-[#1e3a5f]"
        >
          <option value="">All Payment Types</option>
          {analytics.filterOptions.paymentTypes.map((pt) => (
            <option key={pt} value={pt}>
              {pt}
            </option>
          ))}
        </select>

        {activeCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 ml-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters ({activeCount})</span>
          </button>
        )}
      </div>

      {activeLabels.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-medium text-slate-600">Active scope:</span>
          {activeLabels.map((lbl, idx) => (
            <span key={lbl} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span className="text-slate-700 font-medium">{lbl}</span>
            </span>
          ))}
        </div>
      ) : (
        <div className="mt-1.5 text-[11px] text-slate-400">
          Scope: Full loaded date window ({analytics.dateBounds.min || '—'} to {analytics.dateBounds.max || '—'}) · Filters apply uniformly across all dashboards and CSV exports.
        </div>
      )}
    </div>
  );
}

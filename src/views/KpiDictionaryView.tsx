import { useMemo, useState } from 'react';
import { BookOpen, Download, Search } from 'lucide-react';
import { KPI_DICTIONARY, type KpiDefinitionEntry } from '../engine/kpiDefinitions';
import { downloadCsv } from '../utils/formatters';

const CATEGORIES: Array<'ALL' | KpiDefinitionEntry['category']> = [
  'ALL',
  'Commercial',
  'Customer',
  'Product & Seller',
  'Logistics',
  'Satisfaction',
  'Data Governance',
];

export function KpiDictionaryView() {
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | KpiDefinitionEntry['category']>('ALL');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return KPI_DICTIONARY.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.businessDefinition.toLowerCase().includes(q) ||
        item.exactFormula.toLowerCase().includes(q) ||
        item.sourceTablesAndColumns.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, search]);

  const handleExport = () => {
    downloadCsv(
      'commerceiq_kpi_dictionary.csv',
      filtered.map((k) => ({
        id: k.id,
        name: k.name,
        category: k.category,
        business_definition: k.businessDefinition,
        exact_formula: k.exactFormula,
        source_tables_and_columns: k.sourceTablesAndColumns,
        inclusion_exclusion_rules: k.inclusionExclusionRules,
        null_handling: k.nullHandling,
        known_limitations: k.knownLimitations,
      }))
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">KPI & Metric Dictionary</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Canonical business definitions, mathematical formulas, source columns, exclusions, null rules, and known limitations for every CommerceIQ metric.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#152a45] whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export KPI Dictionary CSV
        </button>
      </div>

      {/* Category Filter + Search */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'ALL' ? `All Metrics (${KPI_DICTIONARY.length})` : cat}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px] flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search formula, column, rule..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#1e3a5f]"
          />
        </div>
      </div>

      {/* KPI Entries */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
          No KPI definitions match your search or category filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((kpi) => (
            <article
              key={kpi.id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#1e3a5f] shrink-0" />
                  <h2 className="text-[15px] font-semibold text-slate-900">{kpi.name}</h2>
                </div>
                <span className="text-xs text-slate-500">
                  {kpi.category} · <span className="font-mono">{kpi.id}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs leading-relaxed">
                <div>
                  <div className="font-semibold text-slate-800 mb-0.5">1. Business Definition</div>
                  <p className="text-slate-600">{kpi.businessDefinition}</p>
                </div>

                <div>
                  <div className="font-semibold text-slate-800 mb-0.5">2. Exact Formula</div>
                  <p className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-slate-800">
                    {kpi.exactFormula}
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-slate-800 mb-0.5">3. Source Tables & Columns</div>
                  <p className="font-mono text-[11px] text-slate-600">{kpi.sourceTablesAndColumns}</p>
                </div>

                <div>
                  <div className="font-semibold text-slate-800 mb-0.5">4. Inclusion & Exclusion Rules</div>
                  <p className="text-slate-600">{kpi.inclusionExclusionRules}</p>
                </div>

                <div>
                  <div className="font-semibold text-slate-800 mb-0.5">5. Null & Anomaly Handling</div>
                  <p className="text-slate-600">{kpi.nullHandling}</p>
                </div>

                <div>
                  <div className="font-semibold text-slate-800 mb-0.5">6. Known Limitations</div>
                  <p className="text-slate-600">{kpi.knownLimitations}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

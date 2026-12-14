import { useDeferredValue, useMemo, useState } from 'react';
import { ArrowUpDown, Download, Search } from 'lucide-react';
import { OLIST_TABLE_SPECS } from '../engine/csvParser';
import type { OlistDataset, OlistTableKey } from '../engine/types';
import { downloadCsv, formatInt } from '../utils/formatters';

interface DataExplorerViewProps {
  dataset: OlistDataset;
}

export function DataExplorerView({ dataset }: DataExplorerViewProps) {
  const [selectedTable, setSelectedTable] = useState<OlistTableKey>('orders');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterColumn, setFilterColumn] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const deferredSearch = useDeferredValue(searchTerm);
  const deferredFilterVal = useDeferredValue(filterValue);
  const [sortCol, setSortCol] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(0);
  const pageSize = 25;

  const rawRows = dataset.rawTables[selectedTable] ?? [];
  const meta = dataset.tableMeta[selectedTable];
  const columns = meta?.columns ?? (rawRows[0] ? Object.keys(rawRows[0]).map((n) => ({ name: n, detectedType: 'string' as const, missingCount: 0 })) : []);

  const filteredRows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const fv = deferredFilterVal.trim().toLowerCase();
    if (!q && !(filterColumn && fv)) return rawRows;
    return rawRows.filter((row) => {
      if (filterColumn && fv) {
        const cell = String(row[filterColumn] ?? '').toLowerCase();
        if (!cell.includes(fv)) return false;
      }
      if (q) {
        const match = Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [rawRows, deferredSearch, filterColumn, deferredFilterVal]);

  const sortedRows = useMemo(() => {
    if (!sortCol) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const av = String(a[sortCol] ?? '');
      const bv = String(b[sortCol] ?? '');
      const an = Number(av);
      const bn = Number(bv);
      if (av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)) {
        return sortAsc ? an - bn : bn - an;
      }
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [filteredRows, sortCol, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = sortedRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const handleSelectTable = (key: OlistTableKey) => {
    setSelectedTable(key);
    setFilterColumn('');
    setFilterValue('');
    setSortCol('');
    setPage(0);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Data Explorer</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Inspect raw Olist tables, column types, filter records, and export filtered CSV slices.
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadCsv(`commerceiq_${selectedTable}_filtered.csv`, sortedRows)}
          disabled={sortedRows.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#152a45] disabled:opacity-40 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export Filtered CSV ({formatInt(sortedRows.length)} rows)
        </button>
      </div>

      {/* Table Selector Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-slate-100 rounded-lg">
        {OLIST_TABLE_SPECS.map((spec) => {
          const count = dataset.rawTables[spec.key]?.length ?? 0;
          const active = selectedTable === spec.key;
          return (
            <button
              key={spec.key}
              type="button"
              onClick={() => handleSelectTable(spec.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {spec.label} ({formatInt(count)})
            </button>
          );
        })}
      </div>

      {/* Column Type Schema Strip */}
      <section className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="text-xs font-semibold text-slate-900 mb-2">
          Column Schema & Detected Types ({columns.length} columns)
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
          {columns.map((c) => (
            <span key={c.name} className="inline-flex items-center gap-1.5">
              <span className="font-mono text-slate-900">{c.name}</span>
              <span className="text-slate-400">· {c.detectedType}</span>
              {c.missingCount > 0 && (
                <span className="text-amber-700 font-mono tabular-nums">({c.missingCount} null)</span>
              )}
            </span>
          ))}
        </div>
      </section>

      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(0);
            }}
            placeholder="Search across all columns..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-[#1e3a5f]"
          />
        </div>

        <select
          aria-label="Filter column"
          value={filterColumn}
          onChange={(e) => {
            setFilterColumn(e.target.value);
            setPage(0);
          }}
          className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800"
        >
          <option value="">Filter specific column...</option>
          {columns.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>

        {filterColumn && (
          <input
            type="text"
            value={filterValue}
            onChange={(e) => {
              setFilterValue(e.target.value);
              setPage(0);
            }}
            placeholder={`Contains value in ${filterColumn}...`}
            className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 w-52 focus:outline-none focus:border-[#1e3a5f]"
          />
        )}
      </div>

      {/* Data Grid */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {pageRows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            {rawRows.length === 0
              ? 'This table has 0 rows in the active dataset.'
              : 'No rows match your search or column filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  {columns.map((c) => (
                    <th key={c.name} className="px-3.5 py-2.5 font-medium whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (sortCol === c.name) setSortAsc(!sortAsc);
                          else {
                            setSortCol(c.name);
                            setSortAsc(true);
                          }
                        }}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        <span>{c.name}</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {pageRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {columns.map((c) => (
                      <td
                        key={c.name}
                        className="px-3.5 py-2 text-slate-700 whitespace-nowrap max-w-[240px] truncate"
                        title={row[c.name] ?? ''}
                      >
                        {row[c.name] || <span className="text-slate-300">null</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
          <span className="font-mono tabular-nums">
            Showing {sortedRows.length === 0 ? 0 : safePage * pageSize + 1}–
            {Math.min((safePage + 1) * pageSize, sortedRows.length)} of {formatInt(sortedRows.length)} rows
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-3 py-1 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-mono tabular-nums">
              Page {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="px-3 py-1 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

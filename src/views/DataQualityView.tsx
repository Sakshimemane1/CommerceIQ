import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, ShieldAlert } from 'lucide-react';
import { KpiCard } from '../components/KpiCard';
import type { ComputedAnalytics, ProblematicRecord } from '../engine/types';
import { downloadCsv, formatBRL, formatInt, formatPct } from '../utils/formatters';

interface DataQualityViewProps {
  analytics: ComputedAnalytics;
}

export function DataQualityView({ analytics }: DataQualityViewProps) {
  const { dataQuality } = analytics;
  const [issueFilter, setIssueFilter] = useState<string>('ALL');
  const [colTableFilter, setColTableFilter] = useState<string>('ALL');
  const [selectedRecord, setSelectedRecord] = useState<ProblematicRecord | null>(
    dataQuality.problematicRecords[0] ?? null
  );

  const issueTypes = Array.from(new Set(dataQuality.problematicRecords.map((p) => p.issueType)));
  const filteredProblems =
    issueFilter === 'ALL'
      ? dataQuality.problematicRecords
      : dataQuality.problematicRecords.filter((p) => p.issueType === issueFilter);

  const activeSelectedRecord =
    selectedRecord && filteredProblems.some((p) => p.id === selectedRecord.id)
      ? selectedRecord
      : filteredProblems[0] ?? null;

  const filteredColumns = useMemo(() => {
    return colTableFilter === 'ALL'
      ? dataQuality.columnMissingStats
      : dataQuality.columnMissingStats.filter((c) => c.table === colTableFilter);
  }, [dataQuality.columnMissingStats, colTableFilter]);

  const totalOrphans = dataQuality.referentialChecks.reduce((s, r) => s + r.orphanCount, 0);
  const totalMissing = dataQuality.tableStats.reduce((s, t) => s + t.missingCells, 0);
  const totalDupKeys = dataQuality.tableStats.reduce((s, t) => s + t.duplicateKeys, 0);
  const { reconciliation } = dataQuality;

  const handleDownloadReport = () => {
    const rows = [
      ...dataQuality.tableStats.map((t) => ({
        section: 'Table Summary',
        subject: `${t.label} (${t.fileName})`,
        metric: `Rows=${t.rows}, Missing=${t.missingCells} (${t.missingPct}%), DupRows=${t.duplicateRows}, DupPK=${t.duplicateKeys}, InvalidDates=${t.invalidDates}, ImpossibleSeq=${t.impossibleSequences}, InvalidNum=${t.invalidNumbers}`,
        status: t.duplicateKeys > 0 || t.invalidDates > 0 || t.impossibleSequences > 0 ? 'Attention' : 'Nominal',
      })),
      ...dataQuality.referentialChecks.map((r) => ({
        section: 'Referential Integrity',
        subject: r.name,
        metric: `Checked=${r.checkedRows}, Orphans=${r.orphanCount}`,
        status: r.status,
      })),
      {
        section: 'Reconciliation',
        subject: 'Item Sales Bridge (Raw -> Eligible)',
        metric: `Raw=${reconciliation.rawItemSalesTotal}, Deduped=${reconciliation.deduplicatedItemSalesTotal}, OrphanExcluded=${reconciliation.orphanItemSalesExcluded}, CanceledExcluded=${reconciliation.canceledOrUnavailableItemSalesExcluded}, Eligible=${reconciliation.eligibleItemSalesTotal}`,
        status: 'Reconciled',
      },
      ...dataQuality.problematicRecords.map((p) => ({
        section: 'Flagged Record',
        subject: `${p.table} (${p.recordKey})`,
        metric: `${p.issueType}: ${p.details}`,
        status: p.severity,
      })),
    ];
    downloadCsv('commerceiq_data_quality_report.csv', rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Data Quality & Reconciliation Center</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Audits completeness, primary-key uniqueness, date/sequence validity, and foreign-key integrity. Source records are never silently deleted.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadReport}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#152a45] whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Download Data Quality Report (CSV)
        </button>
      </div>

      {/* Top Score Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Data Quality Score"
          value={`${dataQuality.overallScore} / 100`}
          subtext={dataQuality.scoreBreakdown.weights}
          tone={
            dataQuality.overallScore >= 95
              ? 'positive'
              : dataQuality.overallScore >= 85
                ? 'warning'
                : 'danger'
          }
          definition="Weighted composite: 30% Completeness + 25% Uniqueness + 25% Validity + 20% Referential Integrity."
        />
        <KpiCard
          label="Completeness Score"
          value={`${dataQuality.scoreBreakdown.completenessScore}%`}
          subtext={`${formatInt(totalMissing)} blank cells`}
          definition="Percentage of populated cells across loaded tables."
        />
        <KpiCard
          label="Uniqueness Score"
          value={`${dataQuality.scoreBreakdown.uniquenessScore}%`}
          subtext={`${formatInt(totalDupKeys)} duplicate PKs`}
          definition="Measures exact duplicate rows and duplicate primary keys across loaded tables."
        />
        <KpiCard
          label="Validity Score"
          value={`${dataQuality.scoreBreakdown.validityScore}%`}
          subtext="Dates, sequences & numbers"
          definition="Share of parsed dates, chronological sequences, prices, freight, payments, and review scores passing validation."
        />
        <KpiCard
          label="Referential Integrity"
          value={`${dataQuality.scoreBreakdown.integrityScore}%`}
          subtext={`${formatInt(totalOrphans)} orphan foreign keys`}
          tone={totalOrphans === 0 ? 'positive' : 'warning'}
          definition="Share of foreign key references resolving cleanly to parent primary keys."
        />
      </div>

      {/* Before-and-After Reconciliation */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-[15px] font-semibold text-slate-900">
            Before-and-After Source Reconciliation
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Exact bridge from raw uploaded/loaded CSV rows to deduplicated and analytically eligible totals
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 text-xs">
          <div className="p-5 space-y-2.5 font-mono tabular-nums">
            <div className="font-sans text-xs font-semibold text-slate-900 mb-2">
              Row-Level Deduplication Bridge
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Orders (Raw → Deduplicated):</span>
              <span className="text-slate-900">
                {formatInt(reconciliation.ordersRawCount)} → {formatInt(reconciliation.ordersDeduplicatedCount)}{' '}
                <span className="text-slate-500">(-{reconciliation.ordersDuplicateKeysRemoved} dup PK)</span>
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Order Items (Raw → Deduplicated):</span>
              <span className="text-slate-900">
                {formatInt(reconciliation.itemsRawCount)} → {formatInt(reconciliation.itemsDeduplicatedCount)}{' '}
                <span className="text-slate-500">(-{reconciliation.itemsDuplicateKeysRemoved} dup PK)</span>
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Order Payments (Raw → Deduplicated):</span>
              <span className="text-slate-900">
                {formatInt(reconciliation.paymentsRawCount)} → {formatInt(reconciliation.paymentsDeduplicatedCount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">Order Reviews (Raw → Deduplicated):</span>
              <span className="text-slate-900">
                {formatInt(reconciliation.reviewsRawCount)} → {formatInt(reconciliation.reviewsDeduplicatedCount)}
              </span>
            </div>
          </div>

          <div className="p-5 space-y-2.5 font-mono tabular-nums">
            <div className="font-sans text-xs font-semibold text-slate-900 mb-2">
              Item Sales Value Bridge (BRL)
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">1. Raw Order Items Price Sum:</span>
              <span className="text-slate-900">{formatBRL(reconciliation.rawItemSalesTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">2. After Composite PK Deduplication:</span>
              <span className="text-slate-900">{formatBRL(reconciliation.deduplicatedItemSalesTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">3. Less Orphan Items (Missing Order):</span>
              <span className="text-amber-700">-{formatBRL(reconciliation.orphanItemSalesExcluded)}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-600">4. Less Canceled / Unavailable Orders:</span>
              <span className="text-red-700">
                -{formatBRL(reconciliation.canceledOrUnavailableItemSalesExcluded)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 font-semibold">
              <span className="font-sans text-slate-900">5. Reconciled Eligible Item Sales:</span>
              <span className="text-emerald-700">{formatBRL(reconciliation.eligibleItemSalesTotal)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Table-Level Health Audit */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-[15px] font-semibold text-slate-900">Table-Level Quality Audit</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            File names, row counts, missingness %, duplicates, invalid formats, and impossible timestamp sequences
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="px-4 py-2.5 font-medium">Table (File Name)</th>
                <th className="px-4 py-2.5 font-medium text-right">Rows</th>
                <th className="px-4 py-2.5 font-medium text-right">Missing Cells (%)</th>
                <th className="px-4 py-2.5 font-medium text-right">Dup Rows</th>
                <th className="px-4 py-2.5 font-medium text-right">Dup PKs</th>
                <th className="px-4 py-2.5 font-medium text-right">Invalid Dates</th>
                <th className="px-4 py-2.5 font-medium text-right">Bad TS Seq</th>
                <th className="px-4 py-2.5 font-medium text-right">Invalid Num</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {dataQuality.tableStats.map((t) => (
                <tr key={t.table} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-sans">
                    <div className="font-semibold text-slate-900">{t.label}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{t.fileName}</div>
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatInt(t.rows)}</td>
                  <td className="px-4 py-2.5 text-right text-slate-600">
                    {formatInt(t.missingCells)} ({formatPct(t.missingPct)})
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-700">{formatInt(t.duplicateRows)}</td>
                  <td className={`px-4 py-2.5 text-right ${t.duplicateKeys > 0 ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                    {formatInt(t.duplicateKeys)}
                  </td>
                  <td className={`px-4 py-2.5 text-right ${t.invalidDates > 0 ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                    {formatInt(t.invalidDates)}
                  </td>
                  <td className={`px-4 py-2.5 text-right ${t.impossibleSequences > 0 ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                    {formatInt(t.impossibleSequences)}
                  </td>
                  <td className={`px-4 py-2.5 text-right ${t.invalidNumbers > 0 ? 'text-red-700 font-semibold' : 'text-slate-600'}`}>
                    {formatInt(t.invalidNumbers)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Column Missing-Value % Audit */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">Column-Level Missing Value Percentage</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Completeness profile across individual columns
            </p>
          </div>
          <select
            aria-label="Filter column missing stats by table"
            value={colTableFilter}
            onChange={(e) => setColTableFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800"
          >
            <option value="ALL">All Tables</option>
            {dataQuality.tableStats.map((t) => (
              <option key={t.table} value={t.table}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2 font-medium">Table</th>
                <th className="px-4 py-2 font-medium">Column</th>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium text-right">Rows</th>
                <th className="px-4 py-2 font-medium text-right">Missing Count</th>
                <th className="px-4 py-2 font-medium text-right">Missing %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {filteredColumns.map((col) => (
                <tr key={`${col.table}-${col.column}`} className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-sans text-slate-700">{col.tableLabel}</td>
                  <td className="px-4 py-2 font-medium text-slate-900">{col.column}</td>
                  <td className="px-4 py-2 font-sans text-slate-500">{col.detectedType}</td>
                  <td className="px-4 py-2 text-right text-slate-700">{formatInt(col.rowCount)}</td>
                  <td className="px-4 py-2 text-right text-slate-700">{formatInt(col.missingCount)}</td>
                  <td
                    className={`px-4 py-2 text-right font-medium ${
                      col.missingPct > 20
                        ? 'text-amber-700'
                        : col.missingPct > 0
                          ? 'text-slate-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {formatPct(col.missingPct, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Referential Integrity & Join Multiplication Risks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">Referential Integrity Checks</h3>
            <p className="text-xs text-slate-500 mt-0.5">Foreign key validation across linked tables</p>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {dataQuality.referentialChecks.map((chk) => (
              <div key={chk.name} className="px-5 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-slate-900">{chk.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Checked {formatInt(chk.checkedRows)} rows
                  </div>
                </div>
                <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                  {chk.status === 'Pass' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />0 orphans
                    </span>
                  ) : chk.status === 'Warning' ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {formatInt(chk.orphanCount)} unmapped
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {formatInt(chk.orphanCount)} orphans
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-[15px] font-semibold text-slate-900">Join Multiplication Risk Monitor</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              1-to-N cardinalities that inflate revenue if joined naively
            </p>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {dataQuality.joinMultiplicationRisks.map((risk) => (
              <div key={risk.relationship} className="px-5 py-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{risk.relationship}</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatInt(risk.multiRecordOrders)} multi-row orders (max {risk.maxPerOrder})
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">{risk.mitigation}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Problematic Records Inspector */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">
              Flagged Record Inspector ({formatInt(filteredProblems.length)})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect exact anomaly rows without altering or silently deleting source records
            </p>
          </div>
          <select
            aria-label="Filter problematic records by issue type"
            value={issueFilter}
            onChange={(e) => setIssueFilter(e.target.value)}
            className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white text-slate-800"
          >
            <option value="ALL">All Issue Types ({dataQuality.problematicRecords.length})</option>
            {issueTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {filteredProblems.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No problematic records detected in this category.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="lg:col-span-2 max-h-80 overflow-y-auto divide-y divide-slate-100">
              {filteredProblems.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedRecord(p)}
                  className={`w-full text-left px-5 py-3 text-xs transition-colors ${
                    activeSelectedRecord?.id === p.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {p.issueType} · <span className="font-mono text-slate-600">{p.table}</span>
                    </span>
                    <span
                      className={`font-medium ${
                        p.severity === 'High'
                          ? 'text-red-700'
                          : p.severity === 'Medium'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {p.severity}
                    </span>
                  </div>
                  <div className="text-slate-600 mt-0.5">{p.details}</div>
                </button>
              ))}
            </div>

            <div className="p-4 bg-slate-50/70">
              <div className="text-xs font-semibold text-slate-900 mb-2">Raw Record Payload</div>
              {activeSelectedRecord ? (
                <pre className="text-[11px] font-mono text-slate-700 bg-white border border-slate-200 rounded p-3 overflow-x-auto max-h-64">
                  {JSON.stringify(activeSelectedRecord.rawSample, null, 2)}
                </pre>
              ) : (
                <div className="text-xs text-slate-500">Select a record on the left to inspect.</div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

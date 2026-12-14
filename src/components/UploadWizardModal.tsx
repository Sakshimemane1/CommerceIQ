import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Info,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {
  OLIST_TABLE_SPECS,
  buildDatasetFromRawTables,
  parseCsvFile,
} from '../engine/csvParser';
import type { OlistDataset, OlistTableKey, TableMeta } from '../engine/types';
import { formatInt } from '../utils/formatters';

interface UploadWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentDataset: OlistDataset;
  onApplyDataset: (dataset: OlistDataset) => void;
  onRestoreDemo: () => void;
}

export function UploadWizardModal({
  isOpen,
  onClose,
  currentDataset,
  onApplyDataset,
  onRestoreDemo,
}: UploadWizardModalProps) {
  const [stagedRaw, setStagedRaw] = useState<
    Partial<Record<OlistTableKey, Record<string, string>[]>>
  >({});
  const [stagedMeta, setStagedMeta] = useState<Partial<Record<OlistTableKey, TableMeta>>>({});
  const [selectedPreviewKey, setSelectedPreviewKey] = useState<OlistTableKey>('orders');
  const [isParsing, setIsParsing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [notices, setNotices] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isParsing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isParsing, onClose]);

  if (!isOpen) return null;

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || isParsing) return;
    setIsParsing(true);
    setProgress(5);
    setErrors([]);
    setNotices([]);

    const files = Array.from(fileList);
    const nextRaw = { ...stagedRaw };
    const nextMeta = { ...stagedMeta };
    const parseErrors: string[] = [];
    const parseNotices: string[] = [];
    let firstLoadedKey: OlistTableKey | null = null;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const res = await parseCsvFile(file, (p) => {
          const overall = Math.round(((i + p / 100) / files.length) * 100);
          setProgress(overall);
        });
        nextRaw[res.tableKey] = res.rows;
        nextMeta[res.tableKey] = res.meta;
        if (res.notice) parseNotices.push(res.notice);
        if (!firstLoadedKey) firstLoadedKey = res.tableKey;
      } catch (err) {
        parseErrors.push(err instanceof Error ? err.message : `Failed to parse ${file.name}`);
      }
    }

    setStagedRaw(nextRaw);
    setStagedMeta(nextMeta);
    if (firstLoadedKey) setSelectedPreviewKey(firstLoadedKey);
    setErrors(parseErrors);
    setNotices(parseNotices);
    setProgress(100);
    setIsParsing(false);
  };

  const stagedKeys = Object.keys(stagedMeta) as OlistTableKey[];
  const hasRequiredMinimum =
    Boolean(stagedRaw.orders?.length) && Boolean(stagedRaw.order_items?.length);

  const previewMeta = stagedMeta[selectedPreviewKey];

  // Quick foreign key preview on staged tables
  const stagedOrdersIds = new Set((stagedRaw.orders ?? []).map((r) => (r.order_id ?? '').trim()));
  const stagedCustomersIds = new Set(
    (stagedRaw.customers ?? []).map((r) => (r.customer_id ?? '').trim())
  );
  const orphanItems =
    stagedRaw.orders && stagedRaw.order_items
      ? stagedRaw.order_items.filter((r) => !stagedOrdersIds.has((r.order_id ?? '').trim())).length
      : null;
  const orphanOrders =
    stagedRaw.orders && stagedRaw.customers
      ? stagedRaw.orders.filter((r) => !stagedCustomersIds.has((r.customer_id ?? '').trim())).length
      : null;

  const handleApply = () => {
    if (!hasRequiredMinimum || isParsing) return;
    const dataset = buildDatasetFromRawTables(stagedRaw, stagedMeta, 'uploaded');
    onApplyDataset(dataset);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-wizard-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="upload-wizard-title" className="text-lg font-semibold text-slate-900">
              Olist Dataset Upload & Validation Wizard
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload one or more Olist Brazilian E-Commerce CSV files. Files are automatically matched by schema signature.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload wizard"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Current Status Banner */}
          <div className="px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-700">
                <Database className="w-4 h-4 text-[#1e3a5f] shrink-0" />
                <span>
                  Active Workspace:{' '}
                  <strong className="text-slate-900">
                    {currentDataset.source === 'demo'
                      ? 'Synthetic Demo Dataset (Olist Schema)'
                      : 'User-Uploaded CSV Dataset'}
                  </strong>
                  {' · '}
                  {formatInt(currentDataset.orders.length)} orders loaded
                </span>
              </div>
              {currentDataset.source === 'uploaded' && (
                <button
                  type="button"
                  disabled={isParsing}
                  onClick={() => {
                    onRestoreDemo();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Restore Synthetic Demo
                </button>
              )}
            </div>
            <div className="pt-2 border-t border-slate-200/80 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 font-mono tabular-nums">
              {OLIST_TABLE_SPECS.map((spec) => {
                const m = currentDataset.tableMeta[spec.key];
                if (!m || m.rowCount === 0) return null;
                return (
                  <span key={spec.key}>
                    <span className="text-slate-800 font-medium">{m.fileName}</span> ({formatInt(m.rowCount)})
                  </span>
                );
              })}
            </div>
          </div>

          {/* Dropzone */}
          <label
            className={`block border-2 border-dashed rounded-xl p-6 text-center transition-colors bg-slate-50/60 ${
              isParsing
                ? 'border-slate-200 opacity-60 cursor-wait'
                : 'border-slate-300 hover:border-[#1e3a5f] cursor-pointer'
            }`}
          >
            <input
              type="file"
              accept=".csv,text/csv"
              multiple
              disabled={isParsing}
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
            <Upload className="w-8 h-8 text-[#1e3a5f] mx-auto mb-2" />
            <div className="text-sm font-medium text-slate-900">
              {isParsing
                ? 'Parsing CSV files...'
                : 'Select multiple Olist CSV files to stage & validate'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Supports olist_orders_dataset.csv, olist_order_items_dataset.csv, olist_order_payments_dataset.csv, olist_order_reviews_dataset.csv, olist_customers_dataset.csv, olist_products_dataset.csv, olist_sellers_dataset.csv, olist_geolocation_dataset.csv, and product_category_name_translation.csv.
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Browser limits: up to 50 MB per standard CSV · up to 85 MB for geolocation (auto-compacted by ZIP prefix for memory safety).
            </p>
          </label>

          {/* Progress Bar */}
          {isParsing && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Parsing & validating CSV schema...</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1e3a5f] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Processing Notices (e.g., Geolocation Compaction) */}
          {notices.length > 0 && (
            <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
                <Info className="w-4 h-4 shrink-0" />
                <span>Large File Handling Note</span>
              </div>
              <ul className="list-disc pl-5 text-xs text-blue-800 space-y-1">
                {notices.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Errors */}
          {errors.length > 0 && (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Validation Issues Found</span>
              </div>
              <ul className="list-disc pl-5 text-xs text-red-700 space-y-1">
                {errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Table Checklist Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Schema Detection & File Readiness ({stagedKeys.length}/9 staged)
              </h3>
              <span className="text-xs text-slate-500">
                Minimum required: Orders + Order Items (Customers, Payments, Reviews, Products, Sellers recommended)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {OLIST_TABLE_SPECS.map((spec) => {
                const meta = stagedMeta[spec.key];
                const isSelected = selectedPreviewKey === spec.key && Boolean(meta);
                return (
                  <button
                    key={spec.key}
                    type="button"
                    onClick={() => meta && setSelectedPreviewKey(spec.key)}
                    disabled={!meta}
                    className={`text-left p-3 rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-[#1e3a5f] bg-blue-50/40'
                        : meta
                          ? 'border-slate-200 bg-white hover:border-slate-300'
                          : 'border-slate-200 bg-slate-50/60 opacity-75 cursor-default'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                        {spec.label}
                      </span>
                      {meta ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <span className="text-[11px] text-slate-400">Not staged</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 truncate">
                      {meta ? meta.fileName : spec.expectedFileName}
                    </div>
                    {meta && (
                      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-600 font-mono tabular-nums">
                        <span>{formatInt(meta.rowCount)} rows</span>
                        <span aria-hidden="true">·</span>
                        <span>{meta.columnCount} cols</span>
                        <span aria-hidden="true">·</span>
                        <span className={meta.primaryKeyValid ? 'text-emerald-700' : 'text-amber-700'}>
                          {meta.primaryKeyValid ? 'PK OK' : `${meta.primaryKeyDuplicates} dup PK`}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Staged Validation & 10-Row Preview */}
          {previewMeta && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-slate-900">
                  Preview: {previewMeta.fileName} (First 10 Rows)
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
                  <span>Duplicates: {formatInt(previewMeta.duplicateRowCount)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Missing Cells:{' '}
                    {formatInt(previewMeta.columns.reduce((s, c) => s + c.missingCount, 0))}
                  </span>
                  {orphanOrders !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Orphan Orders→Customers: {formatInt(orphanOrders)}</span>
                    </>
                  )}
                  {orphanItems !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Orphan Items→Orders: {formatInt(orphanItems)}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Column Type Badges */}
              <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                {previewMeta.columns.map((col) => (
                  <span key={col.name} className="inline-flex items-center gap-1">
                    <span className="font-medium text-slate-800">{col.name}</span>
                    <span className="text-slate-400">({col.detectedType})</span>
                    {col.missingCount > 0 && (
                      <span className="text-amber-700 font-mono tabular-nums">
                        [{col.missingCount} null]
                      </span>
                    )}
                  </span>
                ))}
              </div>

              {/* 10-Row Preview Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {previewMeta.columns.map((c) => (
                        <th key={c.name} className="px-3 py-2 font-medium text-slate-600 whitespace-nowrap">
                          {c.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewMeta.previewRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        {previewMeta.columns.map((c) => (
                          <td
                            key={c.name}
                            className="px-3 py-2 text-slate-700 font-mono whitespace-nowrap max-w-[200px] truncate"
                          >
                            {row[c.name] || <span className="text-slate-300">null</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {hasRequiredMinimum
              ? 'Ready to replace active dataset with staged CSV files.'
              : 'Stage at least Orders and Order Items CSV files to apply a new dataset.'}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!hasRequiredMinimum || isParsing}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#152a45] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              Apply Uploaded Dataset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

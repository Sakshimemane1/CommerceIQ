import { useState } from 'react';
import { CheckCircle2, Play, RefreshCw, Upload, XCircle } from 'lucide-react';
import type { ComputedAnalytics, OlistDataset } from '../engine/types';
import { runAnalyticalValidationSuite, type ValidationTestResult } from '../engine/validationTests';
import { formatInt } from '../utils/formatters';

interface SettingsViewProps {
  dataset: OlistDataset;
  analytics: ComputedAnalytics;
  onOpenUploadWizard: () => void;
  onRestoreDemo: () => void;
}

export function SettingsView({
  dataset,
  analytics,
  onOpenUploadWizard,
  onRestoreDemo,
}: SettingsViewProps) {
  const [testResults, setTestResults] = useState<ValidationTestResult[] | null>(null);

  const handleRunTests = () => {
    const res = runAnalyticalValidationSuite(dataset);
    setTestResults(res);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Settings & Validation Suite</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage active dataset source, review analytical metric definitions, and run automated reconciliation tests.
        </p>
      </div>

      {/* Dataset Management */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">Dataset Configuration</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Active mode:{' '}
              <strong className="text-slate-900">
                {dataset.source === 'demo'
                  ? 'Synthetic Demo Dataset (Olist Schema)'
                  : 'User-Uploaded CSV Dataset'}
              </strong>
              {' · '}
              {formatInt(dataset.orders.length)} orders · {formatInt(dataset.order_items.length)} order items · Loaded{' '}
              {dataset.loadedAt.slice(0, 19).replace('T', ' ')} UTC
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenUploadWizard}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#152a45] whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload / Replace CSV Dataset
            </button>
            {dataset.source === 'uploaded' && (
              <button
                type="button"
                onClick={onRestoreDemo}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Switch to Demo Data
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Analytical Validation & Reconciliation Test Suite */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">
              Analytical Validation & Reconciliation Suite
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verifies join multiplication prevention, duplicate/orphan handling, timestamp edge cases, KPI formulas, filter consistency, and reconciliation against raw source tables.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunTests}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            Run Validation Tests
          </button>
        </div>

        {testResults && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {testResults.map((t) => (
              <div key={t.id} className="p-3.5 flex flex-wrap items-start justify-between gap-3 bg-white">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    {t.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                    )}
                    <span>{t.name}</span>
                    <span className="text-[11px] font-normal text-slate-500">· {t.category}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 pl-6">
                    Expected: {t.expected} | Actual: {t.actual}
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    t.passed ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {t.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Analytical Definitions */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <h3 className="text-[15px] font-semibold text-slate-900">Standard Analytical Definitions</h3>
        <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1.5 leading-relaxed">
          {analytics.assumptionsAndExclusions.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

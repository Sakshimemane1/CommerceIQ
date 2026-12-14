import { useState } from 'react';
import { Info } from 'lucide-react';

interface KpiCardProps {
  label: string;
  value: string;
  subtext?: string;
  definition: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export function KpiCard({
  label,
  value,
  subtext,
  definition,
  tone = 'neutral',
}: KpiCardProps) {
  const [showTip, setShowTip] = useState(false);

  const toneValueClass =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'warning'
        ? 'text-amber-700'
        : tone === 'danger'
          ? 'text-red-700'
          : 'text-slate-900';

  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-2 transition-colors hover:border-slate-300">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-medium text-slate-600 leading-snug">{label}</span>
        <div
          className="relative shrink-0"
          onMouseEnter={() => setShowTip(true)}
          onMouseLeave={() => setShowTip(false)}
        >
          <button
            type="button"
            onClick={() => setShowTip((v) => !v)}
            aria-label={`Definition for ${label}`}
            className="p-1 text-slate-400 hover:text-slate-700 rounded focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
          {showTip && (
            <div
              role="tooltip"
              className="absolute right-0 top-7 z-30 w-64 p-3 rounded-lg bg-slate-900 text-white text-xs leading-relaxed shadow-lg"
            >
              <div className="font-semibold text-slate-100 mb-1">{label}</div>
              <div className="text-slate-300">{definition}</div>
            </div>
          )}
        </div>
      </div>

      <div className={`text-2xl font-semibold tracking-tight font-mono tabular-nums ${toneValueClass}`}>
        {value}
      </div>

      {subtext && (
        <div className="text-xs text-slate-500 leading-snug truncate" title={subtext}>
          {subtext}
        </div>
      )}
    </div>
  );
}

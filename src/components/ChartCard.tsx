import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { exportContainerSvgAsPng } from '../utils/formatters';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  exportName?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  heightClass?: string;
}

export function ChartCard({
  title,
  subtitle,
  exportName,
  rightSlot,
  children,
  heightClass = 'h-72',
}: ChartCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [exported, setExported] = useState(false);

  const handleExport = () => {
    if (!exportName) return;
    const ok = exportContainerSvgAsPng(containerRef.current, `${exportName}.png`, title, subtitle);
    if (ok) {
      setExported(true);
      setTimeout(() => setExported(false), 1800);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col gap-4 print-break-avoid">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-slate-900 leading-snug">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2 shrink-0 no-print">
          {rightSlot}
          {exportName && (
            <button
              type="button"
              onClick={handleExport}
              title="Export chart as PNG"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exported ? 'Saved' : 'PNG'}</span>
            </button>
          )}
        </div>
      </div>
      <div ref={containerRef} className={`w-full ${heightClass}`}>
        {children}
      </div>
    </section>
  );
}

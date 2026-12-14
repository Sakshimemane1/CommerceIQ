export function formatBRL(value: number, compact = false): string {
  if (!Number.isFinite(value)) return 'R$ 0.00';
  if (compact && Math.abs(value) >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toFixed(2)}M`;
  }
  if (compact && Math.abs(value) >= 10_000) {
    return `R$ ${(value / 1_000).toFixed(1)}k`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace('BRL', 'R$')
    .replace('R$\u00a0', 'R$ ');
}

export function formatInt(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
}

export function formatPct(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0.0%';
  return `${value.toFixed(decimals)}%`;
}

export function formatScore(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(2);
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const s = val === null || val === undefined ? '' : String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportContainerSvgAsPng(
  containerEl: HTMLElement | null,
  filename: string,
  title?: string,
  subtitle?: string
) {
  if (!containerEl) return false;
  const svg = containerEl.querySelector('svg');
  if (!svg) return false;

  const clone = svg.cloneNode(true) as SVGSVGElement;
  const rect = svg.getBoundingClientRect();
  const width = Math.max(600, Math.round(rect.width || 800));
  const chartHeight = Math.max(300, Math.round(rect.height || 400));
  const paddingX = 20;
  const headerHeight = title ? (subtitle ? 64 : 44) : 12;
  const totalWidth = width + paddingX * 2;
  const totalHeight = chartHeight + headerHeight + 16;

  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(chartHeight));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = totalWidth * 2;
    canvas.height = totalHeight * 2;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(2, 2);

      if (title) {
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 15px "Plus Jakarta Sans", "DM Sans", sans-serif';
        ctx.fillText(title, paddingX, 28, width);
        if (subtitle) {
          ctx.fillStyle = '#64748b';
          ctx.font = '400 11px "DM Sans", sans-serif';
          ctx.fillText(subtitle, paddingX, 46, width);
        }
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(paddingX, headerHeight - 4);
        ctx.lineTo(totalWidth - paddingX, headerHeight - 4);
        ctx.stroke();
      }

      ctx.drawImage(img, paddingX, headerHeight, width, chartHeight);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
  return true;
}

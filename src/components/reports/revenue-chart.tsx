/**
 * Umsatz-Verlauf mit Prognose (serverseitiges SVG): gestapelte Säulen aus „bezahlt“ (voll),
 * „sicher erwartet“ (halbtransparent) und „wahrscheinlich“ (schraffiert). Prognosemonate sind durch
 * eine gestrichelte Linie abgetrennt. Tooltip über <title>, alle Werte zusätzlich in der Tabelle darunter.
 */
export type RevenueBar = { key: string; label: string; title: string; paid: number; secured: number; likely: number; forecast: boolean };

export function RevenueChart({ data, label, format, legend, forecastLabel }: {
  data: RevenueBar[]; label: string; format: (v: number) => string;
  legend: { paid: string; secured: string; likely: string }; forecastLabel: string;
}) {
  const W = 640, H = 220, PAD = { l: 52, r: 8, t: 18, b: 28 }, GAP = 2;
  const total = (d: RevenueBar) => d.paid + d.secured + d.likely;
  const max = Math.max(1, ...data.map(total));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const ticks = [0, top / 2, top];
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const slot = iw / Math.max(1, data.length);
  const bw = Math.min(28, slot * 0.6);
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  const firstForecast = data.findIndex((d) => d.forecast);
  const fills = { paid: "var(--cw-accent)", secured: "color-mix(in srgb, var(--cw-accent) 50%, transparent)", likely: "url(#rev-hatch)" } as const;

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
        <defs>
          <pattern id="rev-hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="color-mix(in srgb, var(--cw-accent) 14%, transparent)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--cw-accent)" strokeWidth="2" />
          </pattern>
        </defs>
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(tk)} y2={y(tk)} stroke="var(--cw-border)" strokeWidth="1" />
            <text x={PAD.l - 6} y={y(tk) + 4} textAnchor="end" fontSize="11" fill="var(--cw-text-3)">{format(tk)}</text>
          </g>
        ))}
        {firstForecast > 0 && (
          <g>
            <line x1={PAD.l + slot * firstForecast} x2={PAD.l + slot * firstForecast} y1={PAD.t - 6} y2={PAD.t + ih} stroke="var(--cw-text-3)" strokeWidth="1" strokeDasharray="3 3" />
            <text x={PAD.l + slot * firstForecast + 4} y={PAD.t - 6} fontSize="11" fill="var(--cw-text-3)">{forecastLabel}</text>
          </g>
        )}
        {data.map((d, i) => {
          const cx = PAD.l + slot * (i + 0.5), x0 = cx - bw / 2;
          const parts = (["paid", "secured", "likely"] as const).filter((k) => d[k] > 0);
          let base = 0;
          const segs = parts.map((k, j) => {
            const yBottom = y(base) - (j > 0 ? GAP : 0);
            base += d[k];
            const yTop = y(base);
            const h = yBottom - yTop;
            if (h <= 0) return null;
            const isTop = j === parts.length - 1;
            const r = isTop ? Math.min(4, bw / 2, h) : 0;
            const path = `M${x0},${yBottom} V${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} H${x0 + bw - r} Q${x0 + bw},${yTop} ${x0 + bw},${yTop + r} V${yBottom} Z`;
            return <path key={k} d={path} fill={fills[k]} pointerEvents="none" />;
          });
          const tip = [`${d.title}: ${format(total(d))}`, ...parts.map((k) => `${legend[k]}: ${format(d[k])}`)].join("\n");
          return (
            <g key={d.key}>
              <rect x={PAD.l + slot * i} y={PAD.t} width={slot} height={ih} fill="transparent"><title>{tip}</title></rect>
              {segs}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--cw-text-3)">{d.label}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-4 text-xs text-fg-2">
        {(["paid", "secured", "likely"] as const).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden><rect width="12" height="12" rx="2" fill={fills[k]} /></svg>
            {legend[k]}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

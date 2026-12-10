/**
 * Schlichtes Säulendiagramm (eine Reihe, serverseitig als SVG): dünne Säulen mit abgerundetem Ende,
 * dezente Achsen, Tooltip über <title>. Die Werte stehen zusätzlich in einer Tabelle darunter.
 */
export function BarChart({ data, label, format }: { data: { key: string; label: string; value: number }[]; label: string; format: (v: number) => string }) {
  const W = 640, H = 200, PAD = { l: 40, r: 8, t: 12, b: 28 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const ticks = [0, top / 2, top];
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const bw = Math.min(28, (iw / Math.max(1, data.length)) * 0.6);
  const y = (v: number) => PAD.t + ih - (v / top) * ih;
  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(tk)} y2={y(tk)} stroke="var(--cw-border)" strokeWidth="1" />
            <text x={PAD.l - 6} y={y(tk) + 4} textAnchor="end" fontSize="11" fill="var(--cw-text-3)">{format(tk)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = PAD.l + (iw / data.length) * (i + 0.5);
          const h = Math.max(0, y(0) - y(d.value));
          const r = Math.min(4, bw / 2, h);
          const x0 = cx - bw / 2, yTop = y(d.value), yBase = y(0);
          const path = h <= 0 ? "" : `M${x0},${yBase} V${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} H${x0 + bw - r} Q${x0 + bw},${yTop} ${x0 + bw},${yTop + r} V${yBase} Z`;
          return (
            <g key={d.key}>
              <rect x={cx - iw / data.length / 2} y={PAD.t} width={iw / data.length} height={ih} fill="transparent"><title>{`${d.label}: ${format(d.value)}`}</title></rect>
              {path && <path d={path} fill="var(--cw-accent)" pointerEvents="none" />}
              {(data.length <= 12 || i % Math.ceil(data.length / 12) === 0) && (
                <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--cw-text-3)">{d.label}</text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

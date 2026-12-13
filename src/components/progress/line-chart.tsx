"use client";

import { useMemo, useRef, useState } from "react";
import type { Point } from "@/lib/progress/series";

interface Props {
  points: Point[];
  average?: Point[];
  goal?: Point[];
  unit: string;
  locale: string;
  decimals: number;
  labels: { values: string; average: string; goal: string; empty: string; chart: string };
}

const W = 640;
const H = 240;
const PAD = { l: 48, r: 16, t: 12, b: 28 };
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  // Bis einschließlich des ersten Strichs ≥ max, damit der höchste Wert nicht aus der Zeichenfläche fällt.
  for (let v = start; ; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
    if (v >= max - step * 0.001 || ticks.length > 50) break;
  }
  return ticks;
}

/** Ein-Achsen-Liniendiagramm (Messwerte, gleitender Durchschnitt, Zielverlauf) mit Fadenkreuz-Tooltip. */
export function ProgressLineChart({ points, average, goal, unit, locale, decimals, labels }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const fmt = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: decimals, minimumFractionDigits: 0 }), [locale, decimals]);
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" }), [locale]);

  const geo = useMemo(() => {
    const all = [...points, ...(average ?? []), ...(goal ?? [])];
    if (!points.length) return null;
    const xs = all.map((p) => toMs(p.date));
    let x0 = Math.min(...xs);
    let x1 = Math.max(...xs);
    if (x0 === x1) { x0 -= 86_400_000 * 3; x1 += 86_400_000 * 3; }
    const ticks = niceTicks(Math.min(...all.map((p) => p.value)), Math.max(...all.map((p) => p.value)));
    const y0 = ticks[0];
    const y1 = ticks[ticks.length - 1];
    const sx = (iso: string) => PAD.l + ((toMs(iso) - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
    const sy = (v: number) => PAD.t + (1 - (v - y0) / (y1 - y0 || 1)) * (H - PAD.t - PAD.b);
    const path = (ps: Point[]) => ps.map((p, i) => `${i ? "L" : "M"}${sx(p.date).toFixed(1)},${sy(p.value).toFixed(1)}`).join(" ");
    const xTicks = [x0, (x0 + x1) / 2, x1].map((ms) => new Date(ms).toISOString().slice(0, 10));
    return { sx, sy, path, ticks, xTicks };
  }, [points, average, goal]);

  if (!geo) return <p className="py-10 text-center text-sm text-fg-3">{labels.empty}</p>;
  const { sx, sy, path, ticks, xTicks } = geo;
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const avgByDate = new Map((average ?? []).map((p) => [p.date, p.value]));

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svg.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    sorted.forEach((p, i) => { if (Math.abs(sx(p.date) - x) < Math.abs(sx(sorted[best].date) - x)) best = i; });
    setHover(best);
  };
  const h = hover !== null ? sorted[hover] : null;
  const withUnit = (v: number) => `${fmt.format(v)}${unit ? ` ${unit}` : ""}`;
  const last = sorted[sorted.length - 1];

  return (
    <figure className="space-y-2">
      <div className="flex flex-wrap gap-4 text-xs text-fg-2" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><svg width="10" height="10"><circle cx="5" cy="5" r="4" fill="var(--cw-accent, #CFAE5A)" /></svg>{labels.values}</span>
        {!!average?.length && <span className="inline-flex items-center gap-1.5"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="var(--cw-accent, #CFAE5A)" strokeWidth="2" /></svg>{labels.average}</span>}
        {!!goal?.length && <span className="inline-flex items-center gap-1.5"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" /></svg>{labels.goal}</span>}
      </div>
      <div className="relative">
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-pan-y select-none" role="img"
          aria-label={`${labels.chart}: ${sorted.length} · ${withUnit(last.value)}`}
          onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} stroke="var(--cw-border)" strokeWidth="1" />
              <text x={PAD.l - 8} y={sy(v) + 4} textAnchor="end" className="fill-fg-3" fontSize="11">{fmt.format(v)}</text>
            </g>
          ))}
          {xTicks.map((d, i) => (
            <text key={d + i} x={sx(d)} y={H - 8} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} className="fill-fg-3" fontSize="11">{dateFmt.format(new Date(toMs(d)))}</text>
          ))}
          {goal && goal.length > 1 && <path d={path(goal)} fill="none" stroke="currentColor" className="text-fg-3" strokeWidth="2" strokeDasharray="6 4" />}
          {goal && goal.length === 1 && <line x1={PAD.l} x2={W - PAD.r} y1={sy(goal[0].value)} y2={sy(goal[0].value)} stroke="currentColor" className="text-fg-3" strokeWidth="2" strokeDasharray="6 4" />}
          {average && average.length > 1 && <path d={path(average)} fill="none" stroke="var(--cw-accent, #CFAE5A)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
          {!average?.length && sorted.length > 1 && <path d={path(sorted)} fill="none" stroke="var(--cw-accent, #CFAE5A)" strokeWidth="2" strokeLinejoin="round" />}
          {sorted.map((p) => (
            <circle key={p.date} cx={sx(p.date)} cy={sy(p.value)} r="4" fill="var(--cw-accent, #CFAE5A)" stroke="var(--cw-surface, #161616)" strokeWidth="2"
              opacity={average?.length ? 0.55 : 1} />
          ))}
          {h && (
            <g pointerEvents="none">
              <line x1={sx(h.date)} x2={sx(h.date)} y1={PAD.t} y2={H - PAD.b} stroke="currentColor" className="text-fg-3" strokeWidth="1" />
              <circle cx={sx(h.date)} cy={sy(h.value)} r="6" fill="var(--cw-accent, #CFAE5A)" stroke="var(--cw-surface, #161616)" strokeWidth="2" />
            </g>
          )}
        </svg>
        {h && (
          <div role="status" className="pointer-events-none absolute top-1 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg"
            style={{ left: `${Math.min(70, Math.max(0, (sx(h.date) / W) * 100 - 10))}%` }}>
            <p className="text-fg-3">{dateFmt.format(new Date(toMs(h.date)))}</p>
            <p className="font-medium text-fg">{labels.values}: {withUnit(h.value)}</p>
            {avgByDate.has(h.date) && <p className="text-fg-2">{labels.average}: {withUnit(avgByDate.get(h.date)!)}</p>}
          </div>
        )}
      </div>
    </figure>
  );
}

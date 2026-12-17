"use client";

import { useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import { formatMoney, formatNumber } from "@/i18n/format";
import { forecast, SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS, type ForecastInput, type ForecastMonth } from "@/lib/admin-insights";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/feedback";

type Key = keyof ForecastInput;
const FIELDS: { key: Key; label: string; min: number; max: number; step: number; euro?: boolean }[] = [
  { key: "months", label: "months", min: 3, max: 36, step: 1 },
  { key: "newCoaches", label: "newCoaches", min: 0, max: 200, step: 1 },
  { key: "newCoachesGrowth", label: "newCoachesGrowth", min: 0, max: 50, step: 0.5 },
  { key: "churnCoachPct", label: "churnCoach", min: 0, max: 30, step: 0.5 },
  { key: "coachArpuCents", label: "arpuCoach", min: 0, max: 30000, step: 100, euro: true },
  { key: "newSelf", label: "newSelf", min: 0, max: 2000, step: 5 },
  { key: "newSelfGrowth", label: "newSelfGrowth", min: 0, max: 500, step: 1 },
  { key: "churnSelfPct", label: "churnSelf", min: 0, max: 40, step: 0.5 },
  { key: "selfArpuCents", label: "arpuSelf", min: 0, max: 5000, step: 50, euro: true },
];

/** Prognose mit Reglern: Startwerte vom Server (Ist-Zahlen oder Beispielwerte), Rechnung im Browser. */
export function ForecastTool({ initial, firstMonth, basis }: { initial: ForecastInput; firstMonth: string; basis: string }) {
  const { t, locale } = useT();
  const [v, setV] = useState<ForecastInput>(initial);
  const rows = useMemo(() => forecast(v, firstMonth), [v, firstMonth]);
  const money = (c: number) => formatMoney(c, locale, "EUR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const last = rows.at(-1);
  const set = (k: Key, raw: number) => setV((p) => ({ ...p, [k]: Number.isFinite(raw) ? raw : 0 }));
  const monthLabel = (m: string) => new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

  return (
    <div className="space-y-6" data-testid="admin-forecast">
      <p className="text-sm text-fg-2">{basis}</p>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => {
          const raw = v[f.key];
          const shown = f.euro ? raw / 100 : raw;
          return (
            <label key={f.key} className="block text-sm">
              <span className="mb-1 flex items-baseline justify-between gap-2">
                <span className="text-fg-2">{t(`adminInsights.revenue.forecast.${f.label}` as never)}</span>
                <input type="number" inputMode="decimal" value={shown} min={f.min / (f.euro ? 100 : 1)} max={f.max / (f.euro ? 100 : 1)} step={f.euro ? 0.01 : f.step}
                  onChange={(e) => set(f.key, f.euro ? Math.round(Number(e.target.value) * 100) : Number(e.target.value))}
                  className="h-9 w-24 rounded-lg border border-line bg-bg-2 px-2 text-right text-sm tabular-nums text-fg focus:border-gold focus:outline-none"
                  aria-label={t(`adminInsights.revenue.forecast.${f.label}` as never)} />
              </span>
              <input type="range" min={f.min} max={f.max} step={f.step} value={Math.min(f.max, raw)} onChange={(e) => set(f.key, Number(e.target.value))}
                className="w-full accent-[var(--cw-accent)]" aria-hidden tabIndex={-1} />
            </label>
          );
        })}
      </div>
      <div><Button type="button" variant="secondary" size="sm" onClick={() => setV(initial)}>{t("adminInsights.revenue.forecast.reset")}</Button></div>

      {last && (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label={t("adminInsights.revenue.forecast.endMrr")} value={money(last.mrrCents)} />
          <StatCard label={t("adminInsights.revenue.forecast.total")} value={money(last.cumulativeCents)} />
          <StatCard label={t("adminInsights.revenue.forecast.endCustomers")}
            value={formatNumber(last.coaches + last.self, locale)}
            hint={t("adminInsights.revenue.forecast.endCustomersValue", { coaches: formatNumber(last.coaches, locale), self: formatNumber(last.self, locale) })} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <figure className="min-w-0">
          <figcaption className="mb-2 text-sm font-medium">{t("adminInsights.revenue.forecast.mrr")}</figcaption>
          <LineChart rows={rows} value={(r) => r.mrrCents} format={money} monthLabel={monthLabel} label={t("adminInsights.revenue.forecast.chartLabel")} />
        </figure>
        <figure className="min-w-0">
          <figcaption className="mb-2 text-sm font-medium">{t("adminInsights.revenue.forecast.cumulative")}</figcaption>
          <LineChart rows={rows} value={(r) => r.cumulativeCents} format={money} monthLabel={monthLabel} label={t("adminInsights.revenue.forecast.chartLabel")}
            reference={{ value: SMALL_BUSINESS_PRIOR_YEAR_LIMIT_CENTS, label: t("adminInsights.revenue.forecast.limitLine") }} />
        </figure>
      </div>

      <details className="rounded-lg border border-line">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">{t("adminInsights.revenue.forecast.tableTitle")}</summary>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-fg-3">
              <tr>
                <th className="px-4 py-2 font-medium">{t("adminInsights.revenue.forecast.table.month")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("adminInsights.revenue.forecast.table.coaches")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("adminInsights.revenue.forecast.table.self")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("adminInsights.revenue.forecast.table.mrr")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("adminInsights.revenue.forecast.table.cumulative")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.month}>
                  <td className="px-4 py-2">{monthLabel(r.month)}</td>
                  <td className="px-4 py-2 text-right">{formatNumber(r.coaches, locale)}</td>
                  <td className="px-4 py-2 text-right">{formatNumber(r.self, locale)}</td>
                  <td className="px-4 py-2 text-right">{money(r.mrrCents)}</td>
                  <td className="px-4 py-2 text-right">{money(r.cumulativeCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Schlanker Linienverlauf (SVG, skaliert mit der Breite); Werte zusätzlich in der Tabelle. */
function LineChart({ rows, value, format, monthLabel, label, reference }: {
  rows: ForecastMonth[]; value: (r: ForecastMonth) => number; format: (v: number) => string; monthLabel: (m: string) => string; label: string;
  reference?: { value: number; label: string };
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 220, PAD = { l: 64, r: 16, t: 16, b: 28 };
  const vals = rows.map(value);
  const maxData = Math.max(1, ...vals);
  const showRef = reference && reference.value <= maxData * 1.6;
  const max = niceMax(Math.max(maxData, showRef ? reference!.value : 0));
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (rows.length <= 1 ? iw / 2 : (i / (rows.length - 1)) * iw);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const ticks = [0, max / 2, max];
  const every = Math.ceil(rows.length / 6);
  const path = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const h = hover != null ? rows[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full" onMouseLeave={() => setHover(null)}>
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(tk)} y2={y(tk)} stroke="var(--cw-border)" strokeWidth="1" />
            <text x={PAD.l - 6} y={y(tk) + 4} textAnchor="end" fontSize="11" fill="var(--cw-text-3)">{format(tk)}</text>
          </g>
        ))}
        {showRef && (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(reference!.value)} y2={y(reference!.value)} stroke="var(--cw-warning)" strokeWidth="1.5" strokeDasharray="4 4" />
            <text x={PAD.l + 4} y={y(reference!.value) - 5} fontSize="11" fill="var(--cw-text-2)">{reference!.label}</text>
          </g>
        )}
        <path d={path} fill="none" stroke="var(--cw-accent)" strokeWidth="2" strokeLinejoin="round" />
        {rows.map((r, i) => (
          <g key={r.month}>
            {(i % every === 0 || i === rows.length - 1) && (
              <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--cw-text-3)">{monthLabel(r.month)}</text>
            )}
            <rect x={x(i) - iw / Math.max(1, rows.length) / 2} y={PAD.t} width={iw / Math.max(1, rows.length)} height={ih} fill="transparent"
              onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} />
          </g>
        ))}
        {h && (
          <g pointerEvents="none">
            <line x1={x(hover!)} x2={x(hover!)} y1={PAD.t} y2={PAD.t + ih} stroke="var(--cw-text-3)" strokeWidth="1" />
            <circle cx={x(hover!)} cy={y(vals[hover!])} r="4" fill="var(--cw-accent)" stroke="var(--cw-surface)" strokeWidth="2" />
          </g>
        )}
        <circle cx={x(rows.length - 1)} cy={y(vals.at(-1) ?? 0)} r="4" fill="var(--cw-accent)" stroke="var(--cw-surface)" strokeWidth="2" />
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg"
          style={{ left: `${Math.min(70, (x(hover!) / W) * 100)}%` }}>
          <p className="font-medium">{monthLabel(h.month)}</p>
          <p className="tabular-nums text-fg-2">{format(vals[hover!])}</p>
        </div>
      )}
    </div>
  );
}

function niceMax(v: number) {
  const step = Math.pow(10, Math.floor(Math.log10(v)));
  return Math.ceil(v / step) * step;
}

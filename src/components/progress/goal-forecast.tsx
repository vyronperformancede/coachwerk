"use client";

import { useMemo, useState } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDate } from "@/i18n/format";
import { intlTag } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import type { Forecast } from "@/lib/progress/forecast";
import { addDays, daysBetween, daysToReach, FORECAST_TONE, isAggressiveWeightRate, MAX_DAYS, projection, sliderRange } from "@/lib/progress/forecast";
import type { Point } from "@/lib/progress/series";
import { Badge } from "@/components/ui/feedback";
import { niceTicks } from "./line-chart";

interface Props {
  forecast: Forecast;
  metricKey: string;
  metricLabel: string;
  unit: string;
  decimals: number;
  targetDate: string | null;
  today: string;
  mode: "coach" | "client";
}


const W = 640;
const H = 220;
const PAD = { l: 48, r: 16, t: 14, b: 28 };
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Prognose-Karte: Kurve mit Trend und Prognose, Was-wäre-wenn-Regler für das Wochentempo. */
export function GoalForecastCard({ forecast: f, metricKey, metricLabel, unit, decimals, targetDate, today, mode }: Props) {
  const { t, locale } = useT();
  const nf = useMemo(() => new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: Math.max(decimals, 1), minimumFractionDigits: 0 }), [locale, decimals]);
  const rateFmt = useMemo(() => new Intl.NumberFormat(intlTag(locale), { maximumFractionDigits: 2, minimumFractionDigits: 0, signDisplay: "exceptZero" }), [locale]);
  const withUnit = (v: number) => `${nf.format(v)}${unit ? ` ${unit}` : ""}`;
  const rateText = (v: number) => `${rateFmt.format(v).replace("-", "−")}${unit ? ` ${unit}` : ""}`;
  const date = (iso: string) => formatDate(iso, locale, "UTC");
  const when = (iso: string) => {
    const d = daysBetween(today, iso);
    return d < 21 ? t("progress.forecast.inDays", { days: d }) : t("progress.forecast.inWeeks", { weeks: Math.round(d / 7) });
  };

  const canSimulate = f.current !== null && f.status !== "reached";
  const range = useMemo(() => sliderRange(f, decimals), [f, decimals]);
  const [rate, setRate] = useState(range.initial);
  const signed = rate * f.direction;
  const trendInDirection = f.ratePerWeek !== null && Math.sign(f.ratePerWeek) === f.direction;
  const touched = !trendInDirection || Math.abs(rate - Math.abs(f.ratePerWeek ?? 0)) > range.step / 2;
  const whatIfDays = f.current !== null ? daysToReach(f.current, f.target, signed) : null;
  const whatIfEta = whatIfDays !== null && whatIfDays <= MAX_DAYS ? addDays(today, whatIfDays) : null;
  const aggressive = isAggressiveWeightRate(metricKey, f.current, signed);

  const headline = (() => {
    switch (f.status) {
      case "reached": return t(mode === "client" ? "progress.forecast.reachedClient" : "progress.forecast.reachedCoach");
      case "onTrack": case "ahead": case "projected": return t(mode === "client" ? "progress.forecast.headlineClient" : "progress.forecast.headlineCoach", { date: date(f.eta!) });
      case "behind": return targetDate && targetDate <= today ? t("progress.forecast.overdue", { date: date(targetDate) })
        : t(mode === "client" ? "progress.forecast.headlineClient" : "progress.forecast.headlineCoach", { date: date(f.eta!) });
      default: return t(`progress.forecast.${f.status}` as MessageKey);
    }
  })();

  return (
    <div className="space-y-4" data-testid="goal-forecast" data-status={f.status}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-lg font-semibold leading-snug text-fg" data-testid="forecast-headline">{headline}</p>
          {f.eta && f.status !== "reached" && f.status !== "tooFar" && <p className="text-sm text-fg-2">{when(f.eta)}</p>}
        </div>
        <Badge tone={FORECAST_TONE[f.status]}>{t(`progress.forecast.status.${f.status}` as MessageKey)}</Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="min-w-0">
      <ForecastChart f={f} today={today} targetDate={targetDate} whatIf={canSimulate && touched ? projection(f.current!, f.target, signed, today) : null}
        format={withUnit} dateFmt={(iso) => new Intl.DateTimeFormat(intlTag(locale), { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" }).format(new Date(toMs(iso)))}
        tickFmt={(v) => nf.format(v)} label={t("progress.forecast.chart", { metric: metricLabel })}
        legend={{ values: t("progress.forecast.legendValues"), trend: t("progress.forecast.legendTrend"), forecast: t("progress.forecast.legendForecast"), whatIf: t("progress.forecast.legendWhatIf"), target: t("progress.forecast.legendTarget"), targetDate: t("progress.forecast.legendTargetDate") }} />

        </div>
        <div className="min-w-0 space-y-4">
      {(f.ratePerWeek !== null || f.requiredPerWeek !== null) && f.status !== "reached" && (
        <ul className="space-y-1 text-sm text-fg-2">
          {f.ratePerWeek !== null && (
            <li className="flex items-center gap-1.5">
              {f.ratePerWeek < 0 ? <TrendingDown className="size-4 text-gold" aria-hidden /> : <TrendingUp className="size-4 text-gold" aria-hidden />}
              {t("progress.forecast.rate", { rate: rateText(f.ratePerWeek) })}
            </li>
          )}
          {f.requiredPerWeek !== null && targetDate && <li>{t("progress.forecast.required", { date: date(targetDate), rate: rateText(f.requiredPerWeek) })}</li>}
        </ul>
      )}

      {canSimulate && (
        <div className="space-y-2 rounded-lg border border-line bg-bg-2 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="forecast-rate" className="text-sm font-medium">{t("progress.forecast.whatIf")}</label>
            <div className="flex flex-wrap gap-1">
              {trendInDirection && <button type="button" data-testid="forecast-reset" className="inline-flex min-h-8 items-center rounded-full border border-line px-3 text-xs text-fg-2 hover:border-gold hover:text-fg" onClick={() => setRate(Math.min(range.max, Math.max(range.min, Math.abs(f.ratePerWeek!))))}>{t("progress.forecast.reset")}</button>}
              {f.requiredPerWeek !== null && Math.sign(f.requiredPerWeek) === f.direction && (
                <button type="button" data-testid="forecast-required" className="inline-flex min-h-8 items-center rounded-full border border-line px-3 text-xs text-fg-2 hover:border-gold hover:text-fg" onClick={() => setRate(Math.min(range.max, Math.max(range.min, Math.abs(f.requiredPerWeek!))))}>{t("progress.forecast.useRequired")}</button>
              )}
            </div>
          </div>
          <input id="forecast-rate" type="range" min={range.min} max={range.max} step={range.step} value={rate} onChange={(e) => setRate(Number(e.target.value))}
            aria-valuetext={rateText(signed)} className="h-9 w-full cursor-pointer" style={{ accentColor: "var(--cw-accent, #CFAE5A)" }} data-testid="forecast-slider" />
          <div className="flex justify-between text-xs text-fg-3" aria-hidden><span>{rateText(range.min * f.direction)}</span><span>{t("progress.forecast.slider")}</span><span>{rateText(range.max * f.direction)}</span></div>
          <p className="text-sm text-fg" role="status" data-testid="forecast-whatif">
            {whatIfEta ? t("progress.forecast.whatIfResult", { rate: rateText(signed), date: date(whatIfEta), when: when(whatIfEta) }) : t("progress.forecast.whatIfTooFar", { rate: rateText(signed) })}
          </p>
          {aggressive && <p className="text-xs text-warning">{t("progress.forecast.aggressive")}</p>}
        </div>
      )}
        </div>
      </div>
      <p className="text-xs text-fg-3">{t("progress.forecast.disclaimer")}</p>
    </div>
  );
}

function ForecastChart({ f, today, targetDate, whatIf, format, dateFmt, tickFmt, label, legend }: {
  f: Forecast; today: string; targetDate: string | null; whatIf: Point[] | null;
  format: (v: number) => string; dateFmt: (iso: string) => string; tickFmt: (v: number) => string; label: string;
  legend: { values: string; trend: string; forecast: string; whatIf: string; target: string; targetDate: string };
}) {
  const main = f.current !== null && f.ratePerWeek !== null && f.status !== "reached" ? projection(f.current, f.target, f.ratePerWeek, today) : null;
  const pts = f.recent;
  const geo = useMemo(() => {
    const dates = [...pts.map((p) => p.date), today, ...(main ?? []).map((p) => p.date), ...(whatIf ?? []).map((p) => p.date)];
    if (targetDate && daysBetween(today, targetDate) <= MAX_DAYS) dates.push(targetDate);
    const vals = [...pts.map((p) => p.value), f.target, ...(main ?? []).map((p) => p.value), ...(whatIf ?? []).map((p) => p.value), ...f.trend.map((p) => p.value)];
    let x0 = Math.min(...dates.map(toMs));
    let x1 = Math.max(...dates.map(toMs));
    if (x1 - x0 < 14 * 86_400_000) { x0 -= 7 * 86_400_000; x1 += 7 * 86_400_000; }
    const ticks = niceTicks(Math.min(...vals), Math.max(...vals));
    const y0 = ticks[0];
    const y1 = ticks[ticks.length - 1];
    const sx = (iso: string) => PAD.l + ((toMs(iso) - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
    const sy = (v: number) => PAD.t + (1 - (v - y0) / (y1 - y0 || 1)) * (H - PAD.t - PAD.b);
    const path = (ps: Point[]) => ps.map((p, i) => `${i ? "L" : "M"}${sx(p.date).toFixed(1)},${sy(p.value).toFixed(1)}`).join(" ");
    const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    return { sx, sy, path, ticks, xTicks: [iso(x0), iso((x0 + x1) / 2), iso(x1)] };
  }, [pts, today, main, whatIf, targetDate, f.target, f.trend]);
  const { sx, sy, path, ticks, xTicks } = geo;
  const end = main?.[1];
  return (
    <figure className="space-y-2">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2" aria-hidden>
        {!!pts.length && <span className="inline-flex items-center gap-1.5"><svg width="10" height="10"><circle cx="5" cy="5" r="4" fill="var(--cw-accent, #CFAE5A)" opacity="0.6" /></svg>{legend.values}</span>}
        {f.trend.length > 1 && <span className="inline-flex items-center gap-1.5"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="var(--cw-accent, #CFAE5A)" strokeWidth="2" /></svg>{legend.trend}</span>}
        {main && <span className="inline-flex items-center gap-1.5"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="var(--cw-accent, #CFAE5A)" strokeWidth="2" strokeDasharray="5 3" /></svg>{legend.forecast}</span>}
        {whatIf && <span className="inline-flex items-center gap-1.5"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="currentColor" strokeWidth="2" strokeDasharray="2 3" /></svg>{legend.whatIf}</span>}
        <span className="inline-flex items-center gap-1.5"><svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 4" opacity="0.5" /></svg>{legend.target}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none" role="img" aria-label={`${label}: ${legend.target} ${format(f.target)}${f.eta ? ` · ${dateFmt(f.eta)}` : ""}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} stroke="var(--cw-border)" strokeWidth="1" />
            <text x={PAD.l - 8} y={sy(v) + 4} textAnchor="end" className="fill-fg-3" fontSize="11">{tickFmt(v)}</text>
          </g>
        ))}
        {xTicks.map((d, i) => (
          <text key={d + i} x={sx(d)} y={H - 8} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} className="fill-fg-3" fontSize="11">{dateFmt(d)}</text>
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={sy(f.target)} y2={sy(f.target)} stroke="currentColor" className="text-fg-3" strokeWidth="1.5" strokeDasharray="6 4" />
        {targetDate && daysBetween(today, targetDate) <= MAX_DAYS && (
          <g>
            <line x1={sx(targetDate)} x2={sx(targetDate)} y1={PAD.t} y2={H - PAD.b} stroke="currentColor" className="text-fg-3" strokeWidth="1" strokeDasharray="2 4" />
            <text x={sx(targetDate) - 4} y={PAD.t + 10} textAnchor="end" className="fill-fg-3" fontSize="10">{legend.targetDate}</text>
          </g>
        )}
        <line x1={sx(today)} x2={sx(today)} y1={PAD.t} y2={H - PAD.b} stroke="var(--cw-border)" strokeWidth="1" />
        {pts.map((p) => <circle key={p.date} cx={sx(p.date)} cy={sy(p.value)} r="3.5" fill="var(--cw-accent, #CFAE5A)" opacity="0.55" />)}
        {f.trend.length > 1 && <path d={path(f.trend)} fill="none" stroke="var(--cw-accent, #CFAE5A)" strokeWidth="2.5" strokeLinecap="round" />}
        {main && main.length > 1 && <path d={path(main)} fill="none" stroke="var(--cw-accent, #CFAE5A)" strokeWidth="2.5" strokeDasharray="7 5" strokeLinecap="round" />}
        {whatIf && whatIf.length > 1 && <path d={path(whatIf)} fill="none" stroke="currentColor" className="text-fg" strokeWidth="2" strokeDasharray="2 4" strokeLinecap="round" />}
        {end && f.eta && f.status !== "tooFar" && (
          <g>
            <circle cx={sx(end.date)} cy={sy(end.value)} r="6" fill="var(--cw-accent, #CFAE5A)" stroke="var(--cw-surface, #161616)" strokeWidth="2" />
          </g>
        )}
        {whatIf?.[1] && whatIf[1].value === f.target && <circle cx={sx(whatIf[1].date)} cy={sy(whatIf[1].value)} r="5" fill="none" stroke="currentColor" className="text-fg" strokeWidth="2" />}
      </svg>
    </figure>
  );
}

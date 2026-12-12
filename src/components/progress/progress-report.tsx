import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { contentLocale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/server/auth";
import { loadGoals, loadMetricDefs, loadSeries } from "@/server/progress";
import { aggregate, rangeStart, RANGES, toDisplay, unitLabel, type RangeKey, type UnitSystem } from "@/lib/progress/series";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { PrintLogo } from "@/components/brand/logo";
import { PrintButton } from "@/app/app/training/[programId]/druck/print-button";
import { ProgressLineChart } from "./line-chart";
import { metricLabel } from "./progress-view";

/** Druckoptimierter Fortschrittsbericht (PDF über die Druckfunktion des Browsers). */
export async function ProgressReport({ clientId, orgId, name, range: rangeParam }: { clientId: string; orgId: string; name: string; range?: string }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const sys = ((await getProfile())?.unit_system as UnitSystem) ?? "metric";
  const today = isoDateInTz(new Date(requestTime()));
  const range: RangeKey = (Object.keys(RANGES) as RangeKey[]).includes(rangeParam as RangeKey) ? (rangeParam as RangeKey) : "90";
  const from = rangeStart(today, range);
  const defs = await loadMetricDefs(supabase, orgId);
  const series = await Promise.all(defs.map(async (d) => ({ def: d, ...(await loadSeries(supabase, clientId, d.key, from)) })));
  const [goals, { data: records }] = await Promise.all([
    loadGoals(supabase, clientId),
    supabase.from("personal_records").select("kind, value, achieved_at, exercises(name_de, name_en)").eq("client_id", clientId).eq("kind", "e1rm").order("value", { ascending: false }).limit(10),
  ]);
  const withData = series.filter((s) => s.points.length > 0);

  return (
    <article className="mx-auto max-w-3xl space-y-6 print:max-w-none">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div className="min-w-0">
          <PrintLogo className="mb-3" />
          <h1 className="text-2xl font-semibold">{t("progress.reportTitle")} · {name}</h1>
          <p className="text-sm text-fg-2">{t("progress.reportPeriod", { from: formatDate(from ?? withData[0]?.points[0]?.date ?? today, locale), to: formatDate(today, locale) })}</p>
          <p className="text-xs text-fg-3">{t("progress.reportGenerated", { date: formatDate(today, locale) })} · {t("progress.noMedical")}</p>
        </div>
        <PrintButton />
      </header>
      {!withData.length && <p className="text-sm text-fg-3">{t("progress.empty")}</p>}
      {withData.map(({ def, points }) => {
        const unit = unitLabel(def.unit, sys, def.customUnit);
        const daily = aggregate(points.map((p) => ({ date: p.date, value: toDisplay(p.value, def.unit, sys) })), "day", def.agg);
        const shown = daily.length > 60 ? aggregate(daily, "week", def.agg) : daily;
        const nf = (v: number) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: def.decimals }).format(v)}${unit ? ` ${unit}` : ""}`;
        const first = daily[0].value;
        const last = daily[daily.length - 1].value;
        return (
          <section key={def.key} className="break-inside-avoid space-y-2">
            <h2 className="text-lg font-semibold">{metricLabel(def, t)}</h2>
            <p className="text-sm text-fg-2">{t("progress.first")}: {nf(first)} · {t("progress.current")}: {nf(last)} · {t("progress.change")}: {last - first >= 0 ? "+" : "−"}{nf(Math.abs(last - first))}</p>
            <ProgressLineChart points={shown} unit={unit} locale={locale} decimals={def.decimals}
              labels={{ values: t("progress.values"), average: t("progress.average"), goal: t("progress.goal"), empty: t("progress.empty"), chart: metricLabel(def, t) }} />
          </section>
        );
      })}
      {goals.length > 0 && (
        <section className="break-inside-avoid">
          <h2 className="mb-2 text-lg font-semibold">{t("progress.goals.title")}</h2>
          <ul className="space-y-1 text-sm">
            {goals.map((g) => {
              const def = defs.find((d) => d.key === g.metric_key);
              return (
                <li key={g.id}>{def ? metricLabel(def, t) : g.metric_key}: {def ? new Intl.NumberFormat(locale, { maximumFractionDigits: def.decimals }).format(toDisplay(g.target_value, def.unit, sys)) : g.target_value} {def ? unitLabel(def.unit, sys, def.customUnit) : ""}
                  {g.target_date && ` (${formatDate(g.target_date, locale)})`} – {t(g.status === "achieved" ? "progress.goals.achieved" : g.status === "cancelled" ? "progress.goals.cancelled" : "common.none" as MessageKey)}</li>
              );
            })}
          </ul>
        </section>
      )}
      {!!records?.length && (
        <section className="break-inside-avoid">
          <h2 className="mb-2 text-lg font-semibold">{t("progress.records")}</h2>
          <ul className="space-y-1 text-sm">
            {records.map((r, i) => {
              const ex = r.exercises as { name_de: string; name_en: string | null } | null;
              return <li key={i}>{(contentLocale(locale) === "en" ? ex?.name_en : null) ?? ex?.name_de}: e1RM {new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(Number(r.value))} kg ({formatDate(r.achieved_at, locale)})</li>;
            })}
          </ul>
        </section>
      )}
    </article>
  );
}

import Link from "next/link";
import { Download, Printer, Trash2 } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey, TranslateFn } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/server/auth";
import { loadGoalForecasts, loadGoals, loadMetricDefs, loadPhotos, loadSeries } from "@/server/progress";
import { FORECAST_TONE, isForecastMetric } from "@/lib/progress/forecast";
import { deleteMeasurementAction, deleteProgressPhotoAction, setGoalStatusAction, setPhotoConsentAction } from "@/server/progress-actions";
import { aggregate, defaultGranularity, goalLine, goalProgress, movingAverage, rangeStart, RANGES, toDisplay, unitLabel, type Granularity, type MetricDef, type RangeKey, type UnitSystem } from "@/lib/progress/series";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ProgressLineChart } from "./line-chart";
import { GoalForecastCard } from "./goal-forecast";
import { GoalForm, MeasurementForm, MetricDefinitionForm, PhotoCompare, PhotoUpload } from "./progress-forms";

export function metricLabel(m: MetricDef, t: TranslateFn) {
  return m.label ?? t(`progress.metrics.${m.key}` as MessageKey);
}

interface Props {
  clientId: string;
  orgId: string;
  mode: "coach" | "client";
  basePath: string;
  reportPath: string;
  params: { metric?: string; range?: string; gran?: string };
  canEdit: boolean;
  canDefine: boolean;
  /** Persönlicher Bereich ohne Tariffunktion „Fortschrittsfotos“: Upload gesperrt, Hinweis auf das Abo. */
  photosLocked?: boolean;
}

const GRANS: Granularity[] = ["day", "week", "month", "year"];

export async function ProgressView({ clientId, orgId, mode, basePath, reportPath, params, canEdit, canDefine, photosLocked = false }: Props) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const profile = await getProfile();
  const sys = (profile?.unit_system as UnitSystem) ?? "metric";
  const today = isoDateInTz(new Date(requestTime()));
  const defs = await loadMetricDefs(supabase, orgId);
  const metric = defs.find((d) => d.key === params.metric) ?? defs[0];
  const range: RangeKey = (Object.keys(RANGES) as RangeKey[]).includes(params.range as RangeKey) ? (params.range as RangeKey) : "90";
  const gran: Granularity = GRANS.includes(params.gran as Granularity) ? (params.gran as Granularity) : defaultGranularity(range);
  const from = rangeStart(today, range);

  const [{ points: rawStored, entries }, goals, photos] = await Promise.all([
    loadSeries(supabase, clientId, metric.key, from), loadGoals(supabase, clientId), loadPhotos(supabase, clientId),
  ]);
  const forecasts = await loadGoalForecasts(supabase, { clientId, orgId, today, sys, defs, goals });
  const metricForecast = forecasts.find((f) => f.goal.metric_key === metric.key);
  const conv = (v: number) => toDisplay(v, metric.unit, sys);
  const unit = unitLabel(metric.unit, sys, metric.customUnit);
  const raw = rawStored.map((p) => ({ date: p.date, value: conv(p.value) }));
  // Tageswerte (z. B. mehrere Messungen/Trainings am Tag) zusammenfassen
  const daily = aggregate(raw, "day", metric.agg);
  const shown = gran === "day" ? daily : aggregate(daily, gran, metric.agg);
  const avg = gran === "day" && metric.agg !== "sum" && daily.length > 2 ? movingAverage(daily, 7) : undefined;
  const activeGoal = goals.find((g) => g.metric_key === metric.key && g.status === "active");
  const goalPts = activeGoal ? goalLine({ ...activeGoal, start_value: activeGoal.start_value === null ? null : conv(activeGoal.start_value), target_value: conv(activeGoal.target_value) }, daily) : undefined;
  const first = daily[0];
  const last = daily[daily.length - 1];
  const nf = (v: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: metric.decimals }).format(v);
  const withUnit = (v: number) => `${nf(v)}${unit ? ` ${unit}` : ""}`;
  const q = (o: Record<string, string>) => `${basePath}?${new URLSearchParams({ metric: metric.key, range, ...o }).toString()}`;
  const metricOptions = defs.filter((d) => d.manual).map((d) => ({ key: d.key, label: metricLabel(d, t) }));
  const dateMap = Object.fromEntries(photos.map((p) => [p.date, formatDate(p.date, locale)]));
  const latestByMetric = (key: string) => key === metric.key ? last?.value : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink href={`/api/progress/${clientId}/csv`} variant="secondary" size="sm"><Download className="size-4" aria-hidden />{t("progress.export")}</ButtonLink>
        <ButtonLink href={`${reportPath}?range=${range}`} variant="secondary" size="sm"><Printer className="size-4" aria-hidden />{t("progress.report")}</ButtonLink>
      </div>

      <nav aria-label={t("progress.values")} className="flex gap-2 overflow-x-auto pb-1">
        {defs.map((d) => (
          <Link key={d.key} href={`${basePath}?${new URLSearchParams({ metric: d.key, range }).toString()}`} aria-current={d.key === metric.key ? "true" : undefined}
            className={cn("inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-sm", d.key === metric.key ? "border-gold text-gold" : "border-line text-fg-2 hover:text-fg")}>
            {metricLabel(d, t)}
          </Link>
        ))}
      </nav>

      {metricForecast && (
        <Card id="prognose" className="scroll-mt-20">
          <CardHeader title={`${t("progress.forecast.title")}: ${metricLabel(metric, t)} → ${withUnit(metricForecast.targetDisplay)}`} description={t("progress.forecast.description")} />
          <CardBody>
            <GoalForecastCard forecast={metricForecast.forecast} metricKey={metric.key} metricLabel={metricLabel(metric, t)} unit={unit} decimals={metric.decimals}
              targetDate={metricForecast.goal.target_date} today={today} mode={mode} />
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title={metricLabel(metric, t)} description={!metric.manual ? t("progress.derivedHint") : undefined} />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <div role="group" aria-label={t("progress.rangeLabel")} className="flex flex-wrap gap-1">
              {(Object.keys(RANGES) as RangeKey[]).map((r) => (
                <Link key={r} href={`${basePath}?${new URLSearchParams({ metric: metric.key, range: r }).toString()}`} aria-current={r === range ? "true" : undefined}
                  className={cn("inline-flex min-h-9 items-center rounded-lg px-2.5", r === range ? "bg-surface-2 text-fg" : "text-fg-3 hover:text-fg")}>{t(`progress.range.${r}`)}</Link>
              ))}
            </div>
            <div role="group" aria-label={t("progress.granLabel")} className="flex flex-wrap gap-1">
              {GRANS.map((g) => (
                <Link key={g} href={q({ gran: g })} aria-current={g === gran ? "true" : undefined}
                  className={cn("inline-flex min-h-9 items-center rounded-lg px-2.5", g === gran ? "bg-surface-2 text-fg" : "text-fg-3 hover:text-fg")}>{t(`progress.gran.${g}`)}</Link>
              ))}
            </div>
          </div>
          {last && (
            <dl className="grid grid-cols-3 gap-3 text-sm" data-testid="progress-summary">
              <div><dt className="text-fg-3">{t("progress.current")}</dt><dd className="text-lg font-semibold tabular-nums">{withUnit(last.value)}</dd></div>
              <div><dt className="text-fg-3">{t("progress.first")}</dt><dd className="tabular-nums">{withUnit(first.value)}</dd></div>
              <div><dt className="text-fg-3">{t("progress.change")}</dt><dd className="tabular-nums">{last.value - first.value >= 0 ? "+" : "−"}{withUnit(Math.abs(last.value - first.value))}</dd></div>
            </dl>
          )}
          <ProgressLineChart points={shown} average={avg} goal={goalPts} unit={unit} locale={locale} decimals={metric.decimals}
            labels={{ values: t("progress.values"), average: t("progress.average"), goal: t("progress.goal"), empty: t("progress.empty"), chart: metricLabel(metric, t) }} />
          {!metricForecast && isForecastMetric(metric.key) && !activeGoal && canEdit && <p className="text-sm text-fg-2">{t("progress.forecast.noGoal", { metric: metricLabel(metric, t) })}</p>}
          <p className="text-xs text-fg-3">{t("progress.noMedical")}</p>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("progress.entries")} />
          <CardBody className="space-y-4">
            {canEdit && metric.manual && <MeasurementForm clientId={clientId} metric={metric.key} unit={unit} today={today} isBodyFat={metric.key === "body_fat"} />}
            {!!entries.length && (
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-sm" data-testid="progress-entries">
                  <thead className="sticky top-0 bg-surface text-left text-xs text-fg-3">
                    <tr><th className="py-2 font-medium">{t("progress.date")}</th><th className="py-2 font-medium">{t("progress.value")}</th><th className="py-2 font-medium">{t("progress.source")}</th><th className="sr-only">{t("common.actions")}</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[...entries].reverse().map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 tabular-nums">{formatDate(e.date, locale)}</td>
                        <td className="py-2 tabular-nums">{withUnit(conv(e.value))}</td>
                        <td className="py-2 text-fg-2">{t(`progress.sources.${e.source}` as MessageKey)}{e.source_note ? ` · ${e.source_note}` : ""}</td>
                        <td className="py-2 text-right">
                          {e.source === "manual" && canEdit && (
                            <form action={deleteMeasurementAction}>
                              <input type="hidden" name="id" value={e.id} /><input type="hidden" name="clientId" value={clientId} />
                              <button type="submit" aria-label={t("progress.deleteEntry")} className="min-h-9 px-2 text-fg-3 hover:text-danger"><Trash2 className="size-4" aria-hidden /></button>
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {canDefine && (
              <div className="border-t border-line pt-4">
                <p className="mb-2 text-sm font-medium">{t("progress.custom.title")}</p>
                <MetricDefinitionForm orgId={orgId} clientId={clientId} />
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t("progress.goals.title")} />
          <CardBody className="space-y-3">
            {!goals.length ? <p className="text-sm text-fg-3">{t("progress.goals.empty")}</p> : (
              <ul className="space-y-2" data-testid="goals">
                {goals.map((g) => {
                  const def = defs.find((d) => d.key === g.metric_key);
                  const u = def ? unitLabel(def.unit, sys, def.customUnit) : "";
                  const cv = (v: number) => (def ? toDisplay(v, def.unit, sys) : v);
                  const pct = goalProgress({ ...g, start_value: g.start_value === null ? null : cv(g.start_value), target_value: cv(g.target_value) }, latestByMetric(g.metric_key));
                  return (
                    <li key={g.id} className="rounded-lg border border-line p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{def ? metricLabel(def, t) : g.metric_key}: {nf(cv(g.target_value))} {u}</span>
                        {g.status !== "active" ? <Badge tone={g.status === "achieved" ? "success" : "neutral"}>{t(g.status === "achieved" ? "progress.goals.achieved" : "progress.goals.cancelled")}</Badge>
                          : pct !== null && <Badge tone="gold">{t("progress.goals.progress", { percent: pct })}</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-fg-3">
                        {g.start_value !== null && `${nf(cv(g.start_value))} ${u} · `}{formatDate(g.start_date, locale)}{g.target_date && ` → ${formatDate(g.target_date, locale)}`}
                      </p>
                      {(() => {
                        const fc = forecasts.find((x) => x.goal.id === g.id)?.forecast;
                        if (!fc) return null;
                        return (
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                            <Badge tone={FORECAST_TONE[fc.status]}>{t(`progress.forecast.status.${fc.status}` as MessageKey)}</Badge>
                            {fc.eta && fc.status !== "reached" && fc.status !== "tooFar" && <span className="text-fg-2">{t("progress.forecast.goalEta", { date: formatDate(fc.eta, locale, "UTC") })}</span>}
                            {g.metric_key !== metric.key && <Link href={`${basePath}?${new URLSearchParams({ metric: g.metric_key, range }).toString()}#prognose`} className="text-gold hover:underline">{t("progress.forecast.open")}</Link>}
                          </p>
                        );
                      })()}
                      {g.note && <p className="mt-1 text-fg-2">{g.note}</p>}
                      {canEdit && g.status === "active" && (
                        <div className="mt-2 flex gap-2">
                          {(["achieved", "cancelled"] as const).map((s) => (
                            <form key={s} action={setGoalStatusAction}>
                              <input type="hidden" name="id" value={g.id} /><input type="hidden" name="clientId" value={clientId} /><input type="hidden" name="status" value={s} />
                              <Button type="submit" variant="ghost" size="sm">{t(s === "achieved" ? "progress.goals.markAchieved" : "progress.goals.cancel")}</Button>
                            </form>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {canEdit && <GoalForm clientId={clientId} metrics={metricOptions} defaultMetric={metric.manual ? metric.key : "weight"} today={today} />}
          </CardBody>
        </Card>
      </div>

      <Card id="fotos" className="scroll-mt-20">
        <CardHeader title={t("progress.photos.title")} description={t("progress.photos.private")} />
        <CardBody className="space-y-5">
          {mode === "client" && (photosLocked
            ? <p className="text-sm text-fg-2"><Link href="/kunde/abo?funktion=progress_photos" className="text-gold underline underline-offset-2">{t("consumerBilling.photosLocked")}</Link></p>
            : <PhotoUpload today={today} guides={photoGuides(photos)} />)}
          {!photos.length ? <p className="text-sm text-fg-3">{t("progress.photos.empty")}</p> : (
            <>
              <PhotoCompare photos={photos.map((p) => ({ file_id: p.file_id, view: p.view, date: p.date, label: p.label ?? "" }))} formatDate={dateMap} />
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="photo-gallery">
                {photos.map((p) => (
                  <li key={p.id} className="space-y-1.5">
                    <a href={`/api/files/${p.file_id}`} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-line hover:border-gold">
                      {/* eslint-disable-next-line @next/next/no-img-element -- private Datei über signierte URL */}
                      <img src={`/api/files/${p.file_id}`} alt={`${t(`progress.photos.views.${p.view}` as MessageKey)} ${formatDate(p.date, locale)}`} loading="lazy" className="aspect-[3/4] w-full object-cover" />
                    </a>
                    <p className="text-xs text-fg-2">{p.label ?? t(`progress.photos.views.${p.view}` as MessageKey)} · {formatDate(p.date, locale)}{p.fromCheckin && ` · ${t("progress.photos.fromCheckin")}`}</p>
                    {!p.fromCheckin && (
                      mode === "client" ? (
                        <div className="flex flex-wrap gap-1">
                          <form action={setPhotoConsentAction}>
                            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="clientId" value={clientId} /><input type="hidden" name="grant" value={p.consent ? "0" : "1"} />
                            <button type="submit" className="min-h-8 rounded px-1 text-xs text-gold hover:text-gold-light" title={t("progress.photos.consentHint")}>
                              {p.consent ? t("progress.photos.consentRevoke") : t("progress.photos.consentGrant")}
                            </button>
                          </form>
                          <form action={deleteProgressPhotoAction}>
                            <input type="hidden" name="id" value={p.id} /><input type="hidden" name="clientId" value={clientId} />
                            <button type="submit" aria-label={t("progress.photos.delete")} className="min-h-8 px-1 text-fg-3 hover:text-danger"><Trash2 className="size-3.5" aria-hidden /></button>
                          </form>
                        </div>
                      ) : (
                        <Badge tone={p.consent ? "success" : "neutral"}>{p.consent ? t("progress.photos.consent") : t("progress.photos.noConsent")}</Badge>
                      )
                    )}
                  </li>
                ))}
              </ul>
              {mode === "client" && <p className="text-xs text-fg-3">{t("progress.photos.consentHint")}</p>}
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

/** Neuestes Foto je Ansicht als Vorlage für die Posen-Hilfe (eigene Ansichten nach Bezeichnung). */
function photoGuides(photos: { file_id: string; view: string; date: string; label?: string | null }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of [...photos].sort((a, b) => a.date.localeCompare(b.date))) {
    out[p.view === "custom" ? `custom:${p.label ?? ""}` : p.view] = `/api/files/${p.file_id}`;
  }
  return out;
}

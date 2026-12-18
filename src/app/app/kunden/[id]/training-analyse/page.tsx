import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatDateTime, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { LIMIT_AREAS } from "@/lib/compass/training";
import { periodFor } from "@/server/reporting";
import { loadCurrentPlan, loadProgressionRule, loadTrainingData } from "@/server/training-analytics";
import { compareBlocks, computeStats, exerciseHistory, plannedVsActual, suggestProgression } from "@/lib/training/analytics";
import { resolvePeriod, PERIOD_PRESETS } from "@/lib/reporting";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { PrintButton } from "@/components/ui/print-button";
import { BarChart } from "@/components/reports/bar-chart";
import { PeriodPicker } from "@/components/reports/period-picker";
import { AdjustmentForm, RuleForm } from "./forms";
import { resetClientRuleAction } from "./actions";
import { PrintLogo } from "@/components/brand/logo";
import { pageMetadata } from "@/lib/page-meta";
import { snapshotExerciseName } from "@/lib/exercise-name";

export const generateMetadata = () => pageMetadata("trainingAnalysis");

const TABS = ["statistik", "bloecke", "autoregulation", "uebung"] as const;
type Tab = (typeof TABS)[number];

export default async function TrainingAnalysisPage({ params, searchParams }: PageProps<"/app/kunden/[id]/training-analyse">) {
  const { permissions } = await requirePermission("progress.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name, organization_id").eq("id", id).maybeSingle();
  if (!client) notFound();
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "statistik";
  const base = `/app/kunden/${id}/training-analyse`;
  const name = `${client.first_name} ${client.last_name}`.trim();
  const canManage = permissions.has("training.manage");
  const n0 = (v: number) => formatNumber(v, locale);
  const muscle = (m: string) => (m === "other" ? t("trainingStats.otherMuscle") : t(`training.muscles.${m}` as MessageKey));

  const nav = (
    <nav aria-label={t("trainingStats.title")} className="mb-4 flex flex-wrap gap-x-1 border-b border-line print:hidden">
      {TABS.filter((k) => k !== "autoregulation" || canManage).map((k) => (
        <Link key={k} href={`${base}?tab=${k}`} aria-current={tab === k ? "page" : undefined}
          className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
          {t(`trainingStats.tabs.${k}` as MessageKey)}
        </Link>
      ))}
    </nav>
  );
  // Reha-Modus: vom Kunden eingetragene Beschwerde-Bereiche
  const { data: limits } = await supabase.from("body_limits").select("areas, note, updated_at").eq("client_id", id).maybeSingle();
  const limitAreas = ((limits?.areas ?? []) as string[]).filter((a) => (LIMIT_AREAS as readonly string[]).includes(a));
  const header = (
    <>
      <Link href={`/app/kunden/${id}`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg print:hidden">← {name}</Link>
      <PrintLogo className="mb-4 hidden print:inline-flex" />
      <PageHeader title={`${t("trainingStats.title")} · ${name}`} description={t("trainingStats.subtitle")} />
      {nav}
      {(limitAreas.length > 0 || limits?.note) && (
        <Alert tone="warning" className="mb-4" title={t("compass.limits.coachTitle")} data-testid="coach-limits">
          {limitAreas.map((a) => t(`compass.limits.areas.${a}` as MessageKey)).join(", ")}{limits?.note ? ` · ${limits.note}` : ""}
          <span className="ml-1 text-xs text-fg-3">({formatDate(limits!.updated_at, locale)})</span>
        </Alert>
      )}
    </>
  );

  // ---------------------------------------------------------------- Statistik
  if (tab === "statistik") {
    const period = await periodFor(client.organization_id, sp, "90", 1100);
    const { sessions, sets, truncated } = await loadTrainingData(id, period.from, period.to);
    const s = computeStats(sessions, sets);
    const qs = `zeitraum=${period.preset}&von=${period.from}&bis=${period.to}`;
    return (
      <>
        {header}
        <PeriodPicker basePath={base} presets={PERIOD_PRESETS} current={period.preset} from={period.from} to={period.to} t={t} />
        <div className="my-4 flex flex-wrap gap-2 print:hidden">
          <a href={`${base}/export?${qs}`} className={buttonClasses("secondary", "sm")}>{t("reports.exportCsv")}</a>
          <PrintButton label={t("reports.print")} />
        </div>
        <p className="mb-4 text-sm text-fg-2">{t("reports.periodLabel", { from: formatDate(period.from, locale), to: formatDate(period.to, locale) })}</p>
        {truncated && <Alert tone="warning" className="mb-4">{t("trainingStats.truncated")}</Alert>}
        {!s.sessions ? (
          <EmptyState title={t("trainingStats.empty")} text={t("trainingStats.emptyText")} />
        ) : (
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label={t("trainingStats.sessions")} value={n0(s.sessions)} hint={t("trainingStats.perWeekHint", { value: formatNumber(s.sessions / Math.max(1, s.perWeek.length), locale, 1) })} />
              <StatCard label={t("trainingStats.volume")} value={`${n0(s.totalVolumeKg)} kg`} hint={t("trainingStats.volumeHint")} />
              <StatCard label={t("trainingStats.setsReps")} value={`${n0(s.totalSets)} / ${n0(s.totalReps)}`} />
              <StatCard label={t("trainingStats.duration")} value={s.avgMinutes != null ? t("trainingStats.minutes", { value: s.avgMinutes }) : "–"}
                hint={t("trainingStats.exertion", { rpe: s.avgRpe != null ? formatNumber(s.avgRpe, locale, 1) : "–", exertion: s.avgExertion != null ? formatNumber(s.avgExertion, locale, 1) : "–" })} />
            </div>
            <Card>
              <CardHeader title={t("trainingStats.weeklyVolume")} description={t("trainingStats.frequency")} />
              <CardBody>
                <BarChart label={t("trainingStats.weeklyVolume")} format={(v) => n0(v)}
                  data={s.perWeek.map((w) => ({ key: w.week, label: w.week.slice(5), value: w.volumeKg }))} />
                <div className="mt-4 overflow-x-auto" tabIndex={0}>
                  <table className="w-full text-sm">
                    <thead className="text-left text-fg-3"><tr><th className="py-2 pr-4">{t("trainingStats.week")}</th><th className="pr-4">{t("trainingStats.sessions")}</th><th className="pr-4">{t("trainingStats.sets")}</th><th>{t("trainingStats.volume")}</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {s.perWeek.map((w) => <tr key={w.week}><td className="py-2 pr-4">{w.week}</td><td className="pr-4 tabular-nums">{w.sessions}</td><td className="pr-4 tabular-nums">{w.sets}</td><td className="tabular-nums">{n0(w.volumeKg)} kg</td></tr>)}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader title={t("trainingStats.byMuscle")} description={t("trainingStats.byMuscleHint")} />
                <CardBody>
                  <ul className="space-y-2">
                    {s.byMuscle.map((m) => {
                      const max = s.byMuscle[0]?.sets || 1;
                      return (
                        <li key={m.muscle} className="text-sm">
                          <div className="flex justify-between gap-2"><span>{muscle(m.muscle)}</span><span className="tabular-nums text-fg-2">{t("trainingStats.setsVolume", { sets: m.sets, volume: n0(m.volumeKg) })}</span></div>
                          <div className="mt-1 h-1.5 rounded-full bg-surface-2" role="presentation"><div className="h-1.5 rounded-full bg-gold" style={{ width: `${Math.round((m.sets / max) * 100)}%` }} /></div>
                        </li>
                      );
                    })}
                  </ul>
                </CardBody>
              </Card>
              <Card>
                <CardHeader title={t("trainingStats.intensity")} description={t("trainingStats.intensityHint")} />
                <CardBody>
                  {!s.intensity.length ? <p className="text-sm text-fg-3">{t("trainingStats.noIntensity")}</p> : (
                    <BarChart label={t("trainingStats.intensity")} format={(v) => `${Math.round(v * 100)} %`}
                      data={s.intensity.map((w) => ({ key: w.week, label: w.week.slice(5), value: w.avgRelative }))} />
                  )}
                </CardBody>
              </Card>
            </div>
            <Card>
              <CardHeader title={t("trainingStats.records")} description={t("workout.e1rmNote")} />
              <div className="overflow-x-auto" tabIndex={0}>
                <table className="w-full text-sm">
                  <thead className="text-left text-fg-3"><tr>
                    <th className="px-5 py-2">{t("trainingStats.exercise")}</th><th className="pr-4">{t("trainingStats.e1rm")}</th>
                    <th className="pr-4">{t("trainingStats.maxWeight")}</th><th className="pr-4">{t("trainingStats.maxReps")}</th><th className="pr-5" />
                  </tr></thead>
                  <tbody className="divide-y divide-line">
                    {s.records.slice(0, 40).map((r) => (
                      <tr key={r.exerciseId}>
                        <td className="px-5 py-2">{r.name}</td>
                        <td className="pr-4 tabular-nums">{r.bestE1rm != null ? `${formatNumber(r.bestE1rm, locale, 1)} kg` : "–"}</td>
                        <td className="pr-4 tabular-nums">{r.maxRepsAtWeight ? `${formatNumber(r.maxRepsAtWeight.weight, locale, 1)} kg × ${r.maxRepsAtWeight.reps}` : "–"}</td>
                        <td className="pr-4 tabular-nums">{r.maxReps ?? "–"}</td>
                        <td className="pr-5 print:hidden"><Link className="text-gold hover:underline" href={`${base}?tab=uebung&uebung=${r.exerciseId}&${qs}`}>{t("trainingStats.history")}</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </>
    );
  }

  // ---------------------------------------------------------------- Übungshistorie
  if (tab === "uebung") {
    const period = await periodFor(client.organization_id, sp, "365", 3660);
    const { sets } = await loadTrainingData(id, period.from, period.to);
    const options = [...new Map(sets.filter((x) => x.exerciseId).map((x) => [x.exerciseId!, x.exerciseName])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
    const exId = typeof sp.uebung === "string" && options.some(([k]) => k === sp.uebung) ? sp.uebung : options[0]?.[0];
    const hist = exId ? exerciseHistory(sets, exId) : [];
    return (
      <>
        {header}
        <form action={base} className="mb-4 flex flex-wrap items-end gap-2 print:hidden">
          <input type="hidden" name="tab" value="uebung" />
          <input type="hidden" name="zeitraum" value={period.preset} />
          <input type="hidden" name="von" value={period.from} />
          <input type="hidden" name="bis" value={period.to} />
          <label className="text-sm text-fg-2"><span className="mb-1 block">{t("trainingStats.exercise")}</span>
            <select name="uebung" defaultValue={exId} className="h-11 min-w-64 rounded-lg border border-line bg-bg-2 px-3 text-sm text-fg">
              {options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <button type="submit" className={buttonClasses("secondary")}>{t("reports.apply")}</button>
        </form>
        {!hist.length ? <EmptyState title={t("trainingStats.empty")} text={t("trainingStats.emptyText")} /> : (
          <div className="space-y-6">
            <Card>
              <CardHeader title={t("trainingStats.e1rmTrend")} description={t("workout.e1rmNote")} />
              <CardBody>
                <BarChart label={t("trainingStats.e1rmTrend")} format={(v) => `${formatNumber(v, locale, 1)}`}
                  data={hist.map((h) => ({ key: h.sessionId, label: formatDate(h.date, locale).slice(0, 6), value: h.bestE1rm ?? 0 }))} />
              </CardBody>
            </Card>
            <Card>
              <div className="overflow-x-auto" tabIndex={0}>
                <table className="w-full text-sm">
                  <thead className="text-left text-fg-3"><tr><th className="px-5 py-2">{t("trainingStats.date")}</th><th className="pr-4">{t("trainingStats.sets")}</th><th className="pr-4">{t("trainingStats.e1rm")}</th><th className="pr-5">{t("trainingStats.volume")}</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {[...hist].reverse().map((h) => (
                      <tr key={h.sessionId}>
                        <td className="px-5 py-2 whitespace-nowrap">{formatDate(h.date, locale)}</td>
                        <td className="pr-4">{h.sets.map((x) => `${x.weightKg ?? "–"}×${x.reps ?? "–"}${x.rir != null ? ` @RIR ${x.rir}` : x.rpe != null ? ` @RPE ${x.rpe}` : ""}`).join(", ")}</td>
                        <td className="pr-4 tabular-nums">{h.bestE1rm != null ? formatNumber(h.bestE1rm, locale, 1) : "–"}</td>
                        <td className="pr-5 tabular-nums">{n0(h.volumeKg)} kg</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </>
    );
  }

  // ---------------------------------------------------------------- Blockvergleich
  if (tab === "bloecke") {
    const period = await periodFor(client.organization_id, {}, "30");
    const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
    const a = resolvePeriod("individuell", one("a_von"), one("a_bis"), period.today, "90");
    const bDefault = resolvePeriod("30", undefined, undefined, period.today);
    const b = one("b_von") ? resolvePeriod("individuell", one("b_von"), one("b_bis"), period.today, "30") : bDefault;
    const aRange = one("a_von") ? a : resolvePeriod("individuell", shiftIso(bDefault.from, -30), shiftIso(bDefault.from, -1), period.today);
    const [da, db] = await Promise.all([loadTrainingData(id, aRange.from, aRange.to), loadTrainingData(id, b.from, b.to)]);
    const sa = computeStats(da.sessions, da.sets), sb = computeStats(db.sessions, db.sets);
    const cmp = compareBlocks(sa, sb);
    const { data: assignments } = await supabase.from("program_assignments").select("id, start_date, end_date, workout_programs(name)").eq("client_id", id).order("start_date", { ascending: false }).limit(10);
    const diff = (v: number | null) => (v == null ? "–" : `${v > 0 ? "+" : ""}${formatNumber(v, locale, 1)} %`);
    const muscles = [...new Set([...sa.byMuscle, ...sb.byMuscle].map((m) => m.muscle))];
    return (
      <>
        {header}
        <form action={base} className="mb-4 grid gap-3 print:hidden sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:items-end">
          <input type="hidden" name="tab" value="bloecke" />
          {([["a_von", aRange.from, "blockAFrom"], ["a_bis", aRange.to, "blockATo"], ["b_von", b.from, "blockBFrom"], ["b_bis", b.to, "blockBTo"]] as const).map(([n, v, l]) => (
            <label key={n} className="text-sm text-fg-2"><span className="mb-1 block">{t(`trainingStats.${l}` as MessageKey)}</span>
              <input type="date" name={n} defaultValue={v} required className="h-11 w-full rounded-lg border border-line bg-bg-2 px-3 text-sm text-fg" />
            </label>
          ))}
          <button type="submit" className={buttonClasses("secondary")}>{t("reports.apply")}</button>
        </form>
        {!!assignments?.length && (
          <p className="mb-4 text-sm text-fg-2 print:hidden">{t("trainingStats.programBlocks")}{" "}
            {assignments.map((as, i) => (
              <span key={as.id}>{i > 0 && " · "}
                <Link className="text-gold hover:underline" href={`${base}?tab=bloecke&a_von=${as.start_date}&a_bis=${as.end_date ?? period.today}&b_von=${b.from}&b_bis=${b.to}`}>
                  {(as.workout_programs as { name: string } | null)?.name ?? "–"} ({formatDate(as.start_date, locale)})
                </Link>
              </span>
            ))}
          </p>
        )}
        <Card>
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full text-sm">
              <thead className="text-left text-fg-3"><tr>
                <th className="px-5 py-2" />
                <th className="pr-4">{t("trainingStats.blockA")}<br /><span className="font-normal">{formatDate(aRange.from, locale)} – {formatDate(aRange.to, locale)}</span></th>
                <th className="pr-4">{t("trainingStats.blockB")}<br /><span className="font-normal">{formatDate(b.from, locale)} – {formatDate(b.to, locale)}</span></th>
                <th className="pr-5">{t("trainingStats.change")}</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                <tr><td className="px-5 py-2">{t("trainingStats.sessions")}</td><td className="tabular-nums">{cmp.sessions.a}</td><td className="tabular-nums">{cmp.sessions.b}</td><td className="pr-5 tabular-nums">{diff(cmp.sessions.diffPct)}</td></tr>
                <tr><td className="px-5 py-2">{t("trainingStats.sets")}</td><td className="tabular-nums">{cmp.sets.a}</td><td className="tabular-nums">{cmp.sets.b}</td><td className="pr-5 tabular-nums">{diff(cmp.sets.diffPct)}</td></tr>
                <tr><td className="px-5 py-2">{t("trainingStats.volume")}</td><td className="tabular-nums">{n0(cmp.volumeKg.a)} kg</td><td className="tabular-nums">{n0(cmp.volumeKg.b)} kg</td><td className="pr-5 tabular-nums">{diff(cmp.volumeKg.diffPct)}</td></tr>
                <tr><td className="px-5 py-2">{t("trainingStats.duration")}</td><td className="tabular-nums">{cmp.avgMinutes.a ?? "–"}</td><td className="tabular-nums">{cmp.avgMinutes.b ?? "–"}</td><td className="pr-5" /></tr>
                <tr><td className="px-5 py-2">{t("trainingStats.avgRpe")}</td><td className="tabular-nums">{cmp.avgRpe.a ?? "–"}</td><td className="tabular-nums">{cmp.avgRpe.b ?? "–"}</td><td className="pr-5" /></tr>
                {muscles.map((m) => (
                  <tr key={m}><td className="px-5 py-2 text-fg-2">{t("trainingStats.setsFor", { muscle: muscle(m) })}</td>
                    <td className="tabular-nums">{sa.byMuscle.find((x) => x.muscle === m)?.sets ?? 0}</td>
                    <td className="tabular-nums">{sb.byMuscle.find((x) => x.muscle === m)?.sets ?? 0}</td><td className="pr-5" /></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </>
    );
  }

  // ---------------------------------------------------------------- Autoregulation
  if (!canManage) notFound();
  const period = await periodFor(client.organization_id, {}, "30");
  const [rule, current, { data: log }, history] = await Promise.all([
    loadProgressionRule(client.organization_id, id),
    loadCurrentPlan(id, period.today),
    supabase.from("training_adjustments").select("id, exercise_name, kind, decision, reason, before, after, created_at, exercises(name_de, name_en, name_tr)").eq("client_id", id).order("created_at", { ascending: false }).limit(30),
    loadTrainingData(id, shiftIso(period.today, -180), period.today),
  ]);
  const exercises = current?.plan.days.filter((d) => !d.is_rest).flatMap((d) => d.exercises.filter((e) => e.measure === "reps_weight").map((e) => ({ ...e, dayName: d.name || t(`training.weekdays.${d.day_index}` as MessageKey) }))) ?? [];
  return (
    <>
      {header}
      <Alert tone="info" className="mb-4">{t("autoreg.disclaimer")}</Alert>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {!current ? <EmptyState title={t("autoreg.noPlan")} text={t("autoreg.noPlanText")} /> : (
            <>
              <Card><CardBody className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{current.program?.name}</p>
                  <p className="text-sm text-fg-2">{t("autoreg.currentWeek", { week: current.plan.weekIndex + 1 })}</p>
                </div>
                {current.program && <ButtonLink href={`/app/training/${current.program.id}`} variant="secondary" size="sm">{current.hasDraft ? t("autoreg.reviewDraft") : t("autoreg.openPlan")}</ButtonLink>}
              </CardBody></Card>
              {!current.individual && <Alert tone="warning">{t("autoreg.notIndividual")}</Alert>}
              {current.hasDraft && <Alert tone="info">{t("autoreg.draftHint")}</Alert>}
              <ul className="space-y-3" data-testid="autoreg-list">
                {exercises.map((e) => {
                  const plan = { sets: e.sets, repsMin: e.reps_min, repsMax: e.reps_max, weightKg: e.weight_kg, rpe: e.rpe, rir: e.rir };
                  const hist = exerciseHistory(history.sets, e.exercise_id);
                  const sug = suggestProgression(plan, hist, rule);
                  const pva = plannedVsActual(plan, hist.at(-1));
                  return (
                    <li key={e.key}>
                      <Card>
                        <CardBody className="space-y-3">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="font-medium">{e.name} <span className="text-sm font-normal text-fg-3">· {e.dayName}</span></p>
                            <SuggestionBadge kind={sug.kind} plateau={sug.plateau} t={t} />
                          </div>
                          <dl className="grid gap-2 text-sm sm:grid-cols-2">
                            <div><dt className="text-fg-3">{t("autoreg.planned")}</dt><dd>{pva.plannedSets} × {pva.plannedReps}{pva.plannedWeight != null ? ` · ${formatNumber(pva.plannedWeight, locale, 1)} kg` : ""}{e.rir != null ? ` · RIR ${e.rir}` : ""}{e.rpe != null ? ` · RPE ${e.rpe}` : ""}</dd></div>
                            <div><dt className="text-fg-3">{hist.at(-1) ? t("autoreg.lastSession", { date: formatDate(hist.at(-1)!.date, locale) }) : t("autoreg.lastSessionNone")}</dt>
                              <dd>{hist.at(-1) ? `${pva.doneSets} × Ø ${pva.avgReps ?? "–"} · ${pva.topWeight != null ? `${formatNumber(pva.topWeight, locale, 1)} kg` : "–"}` : "–"}</dd></div>
                          </dl>
                          <p className="text-sm text-fg-2">{t(`autoreg.reason.${sug.reason}` as MessageKey, sug.params)}</p>
                          {sug.after && current.individual && (
                            <AdjustmentForm clientId={id} workoutExerciseId={e.key} kind={sug.kind === "hold" || sug.kind === "no_data" ? "manual" : sug.kind}
                              method={rule.method} reason={sug.reason} weight={sug.after.weightKg} repsMin={sug.after.repsMin} repsMax={sug.after.repsMax} />
                          )}
                        </CardBody>
                      </Card>
                    </li>
                  );
                })}
              </ul>
              {!exercises.length && <p className="text-sm text-fg-3">{t("autoreg.noExercises")}</p>}
            </>
          )}
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader title={t("autoreg.rule")} description={t(`autoreg.scope.${rule.scope}` as MessageKey)} />
            <CardBody className="space-y-3">
              <RuleForm clientId={id} rule={rule} />
              {rule.scope === "client" && (
                <form action={resetClientRuleAction}><input type="hidden" name="clientId" value={id} />
                  <button type="submit" className="text-sm text-fg-2 underline hover:text-fg">{t("autoreg.resetRule")}</button></form>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("autoreg.log")} />
            <CardBody>
              {!log?.length ? <p className="text-sm text-fg-3">{t("autoreg.logEmpty")}</p> : (
                <ul className="space-y-2 text-sm">
                  {log.map((l) => {
                    const b = l.before as { weight_kg?: number | null; reps_min?: number | null; reps_max?: number | null };
                    const a = l.after as { weight_kg?: number | null; reps_min?: number | null; reps_max?: number | null };
                    return (
                      <li key={l.id} className="rounded-lg border border-line p-2">
                        <div className="flex justify-between gap-2"><span className="font-medium">{snapshotExerciseName(l.exercise_name, l.exercises, locale)}</span><Badge tone={l.decision === "applied" ? "success" : "neutral"}>{t(`autoreg.decision.${l.decision}` as MessageKey)}</Badge></div>
                        {l.decision === "applied" && <p className="text-fg-2">{`${b.weight_kg ?? "–"} kg ${b.reps_min ?? "–"}–${b.reps_max ?? "–"} → ${a.weight_kg ?? "–"} kg ${a.reps_min ?? "–"}–${a.reps_max ?? "–"}`}</p>}
                        <p className="text-xs text-fg-3">{formatDateTime(l.created_at, locale)}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}

function shiftIso(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function SuggestionBadge({ kind, plateau, t }: { kind: string; plateau: boolean; t: Awaited<ReturnType<typeof getT>>["t"] }) {
  const tone = kind === "increase_weight" || kind === "increase_reps" ? "success" : kind === "deload" || kind === "decrease_weight" ? "warning" : "neutral";
  return (
    <span className="flex gap-1">
      {plateau && <Badge tone="warning">{t("autoreg.plateau")}</Badge>}
      <Badge tone={tone}>{t(`autoreg.kind.${kind}` as MessageKey)}</Badge>
    </span>
  );
}

import Link from "next/link";
import { FileUp, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { formatDuration, formatPace } from "@/lib/running/pace";
import { TEMPLATES, weekKm } from "@/lib/running/plans";
import { loadRun, loadRunningOverview } from "@/server/running";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import {
  BestsAndPredictions, ElevationProfile, PaceInfo, PlanCard, PlanSessionList, planHeadline, planSummary, RunList, runKindLabel, sessionText,
  SplitsTable, StatTiles, WeeklyKmChart, km,
} from "./running-ui";
import { RunningPlanForm } from "./plan-form";
import { ClientRunMap } from "./client-map";
import { DeleteRunButton } from "./delete-run-button";

type Mode = "client" | "coach";

/** Übersicht „Laufen“ – für den Kunden (/kunde/laufen) und den Coach (/app/kunden/<id>/laufen). */
export async function RunningOverviewView({ clientId, mode, basePath, today, userId }: { clientId: string; mode: Mode; basePath: string; today: string; userId: string }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const overview = await loadRunningOverview(supabase, clientId, today);
  const runHref = (id: string) => `${basePath}/${id}`;
  const logHref = mode === "client" ? (key: string) => `${basePath}/neu?einheit=${key}` : null;
  return (
    <div className="space-y-5">
      {mode === "client" && (
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`${basePath}/neu`}><Plus className="mr-1 size-4" aria-hidden />{t("running.logRun")}</ButtonLink>
          <ButtonLink href={`${basePath}/neu?gpx=1`} variant="secondary"><FileUp className="mr-1 size-4" aria-hidden />{t("running.importGpx")}</ButtonLink>
        </div>
      )}
      {overview.plan ? (
        <PlanCard view={overview.plan} today={today} t={t} locale={locale} logHref={logHref} runHref={runHref} planHref={`${basePath}/plan`}
          byCoach={mode === "client" && !!overview.plan.plan.created_by && overview.plan.plan.created_by !== userId} />
      ) : (
        <Card>
          <CardHeader title={t("running.plan.none")} description={mode === "client" ? t("running.plan.noneHint") : t("running.plan.noneCoach")} />
          <CardBody className="space-y-3">
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]).map((k) => (
                <li key={k} className="rounded-lg border border-line px-3 py-2 text-sm">
                  <p className="font-medium">{t(`running.races.${k}` as MessageKey)}</p>
                  <p className="text-xs text-fg-3">{t("running.plan.templateInfo", { weeks: TEMPLATES[k].weeks })}</p>
                </li>
              ))}
            </ul>
            <ButtonLink href={`${basePath}/plan`} variant="secondary">{t("running.plan.start")}</ButtonLink>
          </CardBody>
        </Card>
      )}
      <StatTiles overview={overview} t={t} locale={locale} />
      <WeeklyKmChart weeks={overview.weeks} t={t} locale={locale} />
      <BestsAndPredictions overview={overview} t={t} locale={locale} runHref={runHref} />
      <Card>
        <CardHeader title={t("running.list.title")} />
        <CardBody>
          {overview.runs.length ? <RunList runs={overview.runs} t={t} locale={locale} runHref={runHref} /> : (
            <EmptyState title={t("running.list.empty")} text={mode === "client" ? t("running.list.emptyHint") : undefined} />
          )}
        </CardBody>
      </Card>
    </div>
  );
}

/** Laufplan: Formular (anlegen/ändern) und alle Wochen. */
export async function RunningPlanView({ clientId, mode, basePath, today, edit, canEdit = true }: { clientId: string; mode: Mode; basePath: string; today: string; edit: boolean; canEdit?: boolean }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const overview = await loadRunningOverview(supabase, clientId, today);
  const view = overview.plan;
  const runHref = (id: string) => `${basePath}/${id}`;
  const logHref = mode === "client" ? (key: string) => `${basePath}/neu?einheit=${key}` : null;
  const form = (
    <Card>
      <CardHeader title={view ? t("running.plan.edit") : t("running.plan.start")} description={view ? undefined : t("running.plan.noneHint")} />
      <CardBody>
        <RunningPlanForm clientId={mode === "coach" ? clientId : null} today={today} afterSave={basePath}
          initial={view ? { race: view.plan.race, level: view.plan.level, raceDate: view.plan.race_date, raceName: view.plan.race_name ?? "", days: view.plan.days, longDay: view.plan.long_day, goalTimeS: view.plan.goal_time_s } : null} />
      </CardBody>
    </Card>
  );
  if (!view && !canEdit) return <EmptyState title={t("running.plan.none")} />;
  if (canEdit && (!view || edit)) return form;
  if (!view) return form;
  const weeks = Array.from({ length: view.totalWeeks }, (_, i) => i + 1);
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title={planHeadline(view, t, locale)} description={planSummary(view, t)}
          action={canEdit ? <Link href={`${basePath}/plan?bearbeiten=1`} className="text-sm text-gold hover:underline">{t("running.plan.edit")}</Link> : undefined} />
        <CardBody><PaceInfo view={view} t={t} /></CardBody>
      </Card>
      {weeks.map((w) => (
        <Card key={w} className={cn(w === view.currentWeek && "border-gold/60")}>
          <CardHeader title={t("running.plan.week", { week: w, total: view.totalWeeks })} description={t("running.plan.weekKm", { km: formatNumber(weekKm(view.sessions, w), locale, 1) })} />
          <CardBody><PlanSessionList view={view} week={w} t={t} locale={locale} logHref={logHref} runHref={runHref} /></CardBody>
        </Card>
      ))}
      <p className="text-xs text-fg-3">{t("running.plan.disclaimer")}</p>
    </div>
  );
}

/** Einzelner Lauf: Kennzahlen, Karte, Höhenprofil, Splits. */
export async function RunDetailView({ clientId, runId, basePath, mode, today }: { clientId: string; runId: string; basePath: string; mode: Mode; today: string }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const data = await loadRun(supabase, clientId, runId);
  if (!data) return <EmptyState title={t("running.detail.notFound")} action={<ButtonLink href={basePath} variant="secondary">{t("running.back")}</ButtonLink>} />;
  const { run, track } = data;
  let sessionLabel: string | null = null;
  if (run.plan_session && run.running_plan_id) {
    const overview = await loadRunningOverview(supabase, clientId, today);
    const s = overview.plan?.sessions.find((x) => x.key === run.plan_session);
    if (s && overview.plan) sessionLabel = `${t(`running.kinds.${s.kind}` as MessageKey)} – ${sessionText(s, t, locale, overview.plan.plan.race)}`;
  }
  const pace = run.distanceM > 0 ? run.durationS / (run.distanceM / 1000) : null;
  const stats: [string, string][] = [
    [t("running.detail.distance"), t("running.unit.km", { value: km(run.distanceM, locale) })],
    [t("running.detail.time"), formatDuration(run.durationS)],
    ...(pace ? [[t("running.detail.pace"), t("running.unit.pace", { value: formatPace(pace) })] as [string, string]] : []),
    ...(run.avg_heart_rate ? [[t("running.detail.avgHr"), t("running.unit.bpm", { value: run.avg_heart_rate })] as [string, string]] : []),
    ...(run.max_heart_rate ? [[t("running.detail.maxHr"), t("running.unit.bpm", { value: run.max_heart_rate })] as [string, string]] : []),
    ...(run.elevation_gain_m !== null ? [[t("running.detail.elevation"), t("running.unit.m", { value: formatNumber(run.elevation_gain_m, locale) })] as [string, string]] : []),
    ...(run.rpe ? [[t("running.detail.rpe"), t("running.detail.rpeValue", { value: run.rpe })] as [string, string]] : []),
  ];
  return (
    <div className="space-y-5">
      <div>
        <Link href={basePath} className="text-sm text-fg-2 hover:text-fg">← {t("running.back")}</Link>
        <h1 className="mt-2 text-2xl font-semibold" data-testid="run-title">{t("running.detail.title", { kind: runKindLabel(run, t), date: formatDate(run.performed_on, locale) })}</h1>
        {sessionLabel && <p className="mt-1 text-sm text-fg-2">{t("running.detail.planSession", { session: sessionLabel })}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="run-stats">
        {stats.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-xl border border-line bg-surface p-3">
            <dt className="truncate text-xs text-fg-3">{label}</dt>
            <dd className="mt-1 truncate text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {track ? (
        <>
          <Card>
            <CardHeader title={t("running.detail.map")} description={track.privacy_trim_m > 0 ? t("running.detail.privacyTrimmed", { meters: track.privacy_trim_m }) : undefined} />
            <CardBody><ClientRunMap track={track.track} label={t("running.detail.mapLabel")} /></CardBody>
          </Card>
          {track.profile.length > 1 && (
            <Card>
              <CardHeader title={t("running.detail.profile")} />
              <CardBody><ElevationProfile profile={track.profile} t={t} /></CardBody>
            </Card>
          )}
          {track.splits.length > 0 && (
            <Card>
              <CardHeader title={t("running.detail.splits")} />
              <CardBody><SplitsTable splits={track.splits} t={t} locale={locale} /></CardBody>
            </Card>
          )}
        </>
      ) : <p className="text-sm text-fg-3">{t("running.detail.noTrack")}</p>}
      {run.notes && (
        <Card>
          <CardHeader title={t("running.detail.notes")} />
          <CardBody><p className="whitespace-pre-wrap text-sm text-fg-2">{run.notes}</p></CardBody>
        </Card>
      )}
      {mode === "client" && <div className="flex justify-end"><DeleteRunButton id={run.id} /></div>}
    </div>
  );
}

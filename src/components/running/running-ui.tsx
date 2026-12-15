import Link from "next/link";
import { Check, ChevronRight, CircleDashed, Flag, MapPin, X } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey, TranslateFn } from "@/i18n/translate";
import { EFFORT_KEYS, formatDuration, formatPace, RACE_DISTANCES, RACE_KEYS, type RaceKey } from "@/lib/running/pace";
import { mondayOf, TEMPLATES, weekKm, type PaceRange, type PlanSession } from "@/lib/running/plans";
import type { PlanView, RunningOverview, RunRow, RunTrack } from "@/server/running";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";

export const km = (m: number, locale: Locale, digits = 2) => formatNumber(m / 1000, locale, digits);

export function paceText(r: PaceRange | undefined) {
  if (!r) return null;
  return r.min === r.max ? formatPace(r.min) : `${formatPace(r.min)}–${formatPace(r.max)}`;
}

export function runKindLabel(run: Pick<RunRow, "run_kind" | "activity_type">, t: TranslateFn) {
  if (run.run_kind) return t(`running.kinds.${run.run_kind}` as MessageKey);
  return t(`running.types.${run.activity_type === "treadmill" ? "treadmill" : "running"}` as MessageKey);
}

export function sessionText(s: PlanSession, t: TranslateFn, locale: Locale, race: RaceKey) {
  const n = (v: number) => formatNumber(v, locale, 1);
  switch (s.kind) {
    case "tempo": return t("running.plan.session.tempo", { tempo: n(s.tempoKm ?? 0) });
    case "interval": return t("running.plan.session.interval", { reps: s.reps ?? 0, rep: s.repM ?? 0, rec: s.recoveryM ?? 0 });
    case "race": return t("running.plan.session.race", { race: t(`running.races.${race}` as MessageKey) });
    default: return t(`running.plan.session.${s.kind}` as MessageKey, { km: n(s.distanceKm) });
  }
}

export function StatTiles({ overview, t, locale }: { overview: RunningOverview; t: TranslateFn; locale: Locale }) {
  const tiles = [
    { label: t("running.stats.thisWeek"), value: t("running.unit.km", { value: formatNumber(overview.thisWeekKm, locale, 1) }) },
    { label: t("running.stats.total"), value: t("running.unit.km", { value: formatNumber(overview.totalKm, locale, 1) }) },
    { label: t("running.stats.runs"), value: formatNumber(overview.runs.length, locale) },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3" data-testid="running-stats">
      {tiles.map((x) => (
        <div key={x.label} className="min-w-0 rounded-xl border border-line bg-surface p-3">
          <p className="truncate text-xs text-fg-3">{x.label}</p>
          <p className="mt-1 truncate text-lg font-semibold tabular-nums sm:text-xl">{x.value}</p>
        </div>
      ))}
    </div>
  );
}

export function WeeklyKmChart({ weeks, t, locale }: { weeks: RunningOverview["weeks"]; t: TranslateFn; locale: Locale }) {
  const max = Math.max(5, ...weeks.map((w) => w.km));
  return (
    <Card>
      <CardHeader title={t("running.stats.weeklyKm")} />
      <CardBody>
        <ul className="flex h-36 items-end gap-1 sm:gap-1.5" data-testid="weekly-km">
          {weeks.map((w, i) => {
            const label = t("running.stats.weeklyKmLabel", { date: formatDate(w.start, locale), km: formatNumber(w.km, locale, 1) });
            return (
              <li key={w.start} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={label} aria-label={label}>
                {w.km > 0 && <span className="text-[10px] tabular-nums text-fg-3">{formatNumber(w.km, locale, 0)}</span>}
                <span className={cn("w-full rounded-t", i === weeks.length - 1 ? "bg-gold" : "bg-gold/45")} style={{ height: `${Math.max(w.km > 0 ? 4 : 1, (w.km / max) * 100)}%` }} />
              </li>
            );
          })}
        </ul>
        <div className="mt-1 flex justify-between text-[10px] text-fg-3">
          <span>{formatDate(weeks[0].start, locale)}</span>
          <span>{formatDate(weeks[weeks.length - 1].start, locale)}</span>
        </div>
      </CardBody>
    </Card>
  );
}

export function BestsAndPredictions({ overview, t, locale, runHref }: { overview: RunningOverview; t: TranslateFn; locale: Locale; runHref: (id: string) => string }) {
  const bests = EFFORT_KEYS.filter((k) => overview.bests[k]);
  const preds = RACE_KEYS.filter((k) => overview.predictions[k]);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader title={t("running.stats.bests")} description={t("running.stats.bestsHint")} />
        <CardBody>
          {bests.length ? (
            <ul className="divide-y divide-line" data-testid="running-bests">
              {bests.map((k) => {
                const b = overview.bests[k]!;
                return (
                  <li key={k}>
                    <Link href={runHref(b.activityId)} className="flex items-center justify-between gap-2 py-2 text-sm hover:text-gold">
                      <span className="min-w-0 truncate">{t(`running.efforts.${k}` as MessageKey)}</span>
                      <span className="flex items-center gap-2"><span className="font-semibold tabular-nums">{formatDuration(b.timeS)}</span><span className="text-xs text-fg-3">{formatDate(b.date, locale)}</span></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-fg-3">{t("running.stats.noBests")}</p>}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("running.stats.predictions")} description={t("running.stats.predictionsHint")} />
        <CardBody>
          {preds.length ? (
            <ul className="divide-y divide-line" data-testid="running-predictions">
              {preds.map((k) => {
                const p = overview.predictions[k]!;
                return (
                  <li key={k} className="flex flex-wrap items-center justify-between gap-x-2 py-2 text-sm">
                    <span>{t(`running.races.${k}` as MessageKey)}</span>
                    <span className="text-right">
                      <span className="font-semibold tabular-nums">{formatDuration(p.timeS)}</span>
                      <span className="ml-2 text-xs text-fg-3">{formatPace(p.timeS / (RACE_DISTANCES[k] / 1000))} /km</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-fg-3">{t("running.stats.noPredictions")}</p>}
        </CardBody>
      </Card>
    </div>
  );
}

export function RunList({ runs, t, locale, runHref, limit = 20 }: { runs: RunRow[]; t: TranslateFn; locale: Locale; runHref: (id: string) => string; limit?: number }) {
  return (
    <ul className="divide-y divide-line" data-testid="run-list">
      {runs.slice(0, limit).map((r) => (
        <li key={r.id}>
          <Link href={runHref(r.id)} className="flex items-center gap-3 py-3 hover:text-gold">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {runKindLabel(r, t)}
                {r.source === "gpx" && <Badge tone="gold"><MapPin className="mr-0.5 inline size-3" aria-hidden />{t("running.list.gpx")}</Badge>}
                {r.plan_session && <Badge>{t("running.list.plan")}</Badge>}
              </span>
              <span className="block text-xs text-fg-3">
                {formatDate(r.performed_on, locale)} · {t("running.unit.km", { value: km(r.distanceM, locale) })} · {formatDuration(r.durationS)}
                {r.distanceM > 0 && ` · ${t("running.unit.pace", { value: formatPace(r.durationS / (r.distanceM / 1000)) })}`}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SessionIcon({ done, missed, kind }: { done: boolean; missed: boolean; kind: string }) {
  if (done) return <span className="grid size-7 shrink-0 place-items-center rounded-full bg-success/15 text-success"><Check className="size-4" aria-hidden /></span>;
  if (kind === "race") return <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gold/15 text-gold"><Flag className="size-4" aria-hidden /></span>;
  if (missed) return <span className="grid size-7 shrink-0 place-items-center rounded-full bg-danger/10 text-danger"><X className="size-4" aria-hidden /></span>;
  return <span className="grid size-7 shrink-0 place-items-center rounded-full bg-bg-2 text-fg-3"><CircleDashed className="size-4" aria-hidden /></span>;
}

/** Einheiten einer Planwoche mit Status, Zieltempo und Aktion (Eintragen / Lauf ansehen). */
export function PlanSessionList({ view, week, t, locale, logHref, runHref }: {
  view: PlanView; week: number; t: TranslateFn; locale: Locale; logHref: ((key: string) => string) | null; runHref: (id: string) => string;
}) {
  const sessions = view.sessions.filter((s) => s.week === week);
  return (
    <ul className="divide-y divide-line" data-testid={`plan-week-${week}`}>
      {sessions.map((s) => {
        const st = view.statuses.get(s.key)!;
        const pace = paceText(view.paces?.[s.kind]);
        return (
          <li key={s.key} className={cn("flex items-start gap-3 py-3", st.today && "rounded-lg bg-gold/5 px-2")} data-session={s.key}>
            <SessionIcon done={st.done} missed={st.missed} kind={s.kind} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
                <span>{t(`running.kinds.${s.kind}` as MessageKey)}</span>
                <span className="text-xs font-normal text-fg-3">{t(`running.weekdays.${(new Date(`${s.date}T00:00:00Z`).getUTCDay() || 7)}` as MessageKey)}, {formatDate(s.date, locale)}</span>
                {st.today && <Badge tone="gold">{t("running.plan.today")}</Badge>}
                {st.done && <Badge tone="success">{t("running.plan.done")}</Badge>}
                {st.missed && <Badge tone="danger">{t("running.plan.missed")}</Badge>}
              </p>
              <p className="text-sm text-fg-2">{sessionText(s, t, locale, view.plan.race)}</p>
              <p className="text-xs text-fg-3">
                {pace ? t("running.plan.pace", { pace: `${pace} /km` }) : t(`running.plan.effort.${s.kind}` as MessageKey)}
              </p>
            </div>
            {st.activityId ? (
              <Link href={runHref(st.activityId)} className="shrink-0 text-xs text-gold hover:underline">{t("running.plan.viewRun")}</Link>
            ) : logHref ? (
              <Link href={logHref(s.key)} className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-xs hover:border-gold/60">{t("running.plan.log")}</Link>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function planHeadline(view: PlanView, t: TranslateFn, locale: Locale) {
  const date = formatDate(view.plan.race_date, locale);
  return view.plan.race_name ? t("running.plan.raceOnNamed", { name: view.plan.race_name, date }) : t("running.plan.raceOn", { date });
}

export function planSummary(view: PlanView, t: TranslateFn) {
  return t("running.plan.summary", {
    race: t(`running.races.${view.plan.race}` as MessageKey), level: t(`running.levels.${view.plan.level}` as MessageKey), weeks: TEMPLATES[view.plan.race].weeks,
  });
}

export function daysToRace(view: PlanView, today: string) {
  return Math.round((Date.parse(`${view.plan.race_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

/** Kompakte Plankarte für die Übersicht: Countdown, aktuelle Woche, Zieltempos. */
export function PlanCard({ view, today, t, locale, logHref, runHref, planHref, byCoach }: {
  view: PlanView; today: string; t: TranslateFn; locale: Locale; logHref: ((key: string) => string) | null; runHref: (id: string) => string; planHref: string; byCoach: boolean;
}) {
  const days = daysToRace(view, today);
  const firstDay = view.sessions[0] ? mondayOf(view.sessions[0].date) : today;
  const week = view.currentWeek === 0 ? 1 : view.currentWeek;
  return (
    <Card data-testid="running-plan-card">
      <CardHeader
        title={planHeadline(view, t, locale)}
        description={`${planSummary(view, t)}${byCoach ? ` · ${t("running.plan.byCoach")}` : ""}`}
        action={<Link href={planHref} className="text-sm text-gold hover:underline">{t("running.plan.showAll")}</Link>}
      />
      <CardBody className="space-y-3">
        <p className="text-sm text-fg-2">
          {days > 0 ? t("running.plan.upcoming", { days }) : days === 0 ? t("running.plan.raceToday") : t("running.plan.finished")}
          {view.currentWeek === 0 && ` · ${t("running.plan.notStarted", { date: formatDate(firstDay, locale) })}`}
        </p>
        {days >= 0 && (
          <>
            <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-medium">
              <span>{t("running.plan.week", { week, total: view.totalWeeks })}</span>
              <span className="text-xs text-fg-3">{t("running.plan.weekKm", { km: formatNumber(weekKm(view.sessions, week), locale, 1) })}</span>
            </p>
            <PlanSessionList view={view} week={week} t={t} locale={locale} logHref={logHref} runHref={runHref} />
          </>
        )}
        <PaceInfo view={view} t={t} />
      </CardBody>
    </Card>
  );
}

export function PaceInfo({ view, t }: { view: PlanView; t: TranslateFn }) {
  const p = view.paces;
  if (!p) return <p className="text-xs text-fg-3">{t("running.plan.pacesNone")}</p>;
  const goal = view.paceBaseS ?? 0;
  return (
    <div className="rounded-lg border border-line p-3">
      <p className="text-sm font-medium">{t("running.plan.paces")}</p>
      <p className="mb-2 text-xs text-fg-3">{view.paceSource === "goal" ? t("running.plan.pacesGoal", { time: formatDuration(goal) }) : t("running.plan.pacesPrediction", { time: formatDuration(goal) })}</p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm sm:grid-cols-3" data-testid="pace-targets">
        {(["easy", "long", "tempo", "interval", "recovery", "race"] as const).map((k) => (
          <div key={k} className="min-w-0">
            <dt className="truncate text-xs text-fg-3">{t(`running.kinds.${k}` as MessageKey)}</dt>
            <dd className="tabular-nums">{paceText(p[k])} /km</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ElevationProfile({ profile, t }: { profile: [number, number][]; t: TranslateFn }) {
  if (profile.length < 2) return null;
  const W = 600, H = 140;
  const maxKm = profile[profile.length - 1][0] || 1;
  const eles = profile.map((p) => p[1]);
  const min = Math.min(...eles), max = Math.max(...eles);
  const span = Math.max(20, max - min);
  const x = (k: number) => (k / maxKm) * W;
  const y = (e: number) => H - 8 - ((e - min) / span) * (H - 24);
  const line = profile.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ");
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" role="img" aria-label={t("running.detail.profileLabel", { min: Math.round(min), max: Math.round(max) })} preserveAspectRatio="none">
        <path d={`${line} L${W},${H} L0,${H} Z`} className="fill-gold/15" />
        <path d={line} className="fill-none stroke-gold" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs text-fg-3">
        <span>{Math.round(min)} m</span><span>{Math.round(max)} m</span>
      </figcaption>
    </figure>
  );
}

export function SplitsTable({ splits, t, locale }: { splits: RunTrack["splits"]; t: TranslateFn; locale: Locale }) {
  if (!splits.length) return null;
  const paces = splits.map((s) => s.s / (s.d / 1000));
  const fastest = Math.min(...paces), slowest = Math.max(...paces);
  const cumulative = splits.map((_, i) => splits.slice(0, i + 1).reduce((sum, x) => sum + x.d, 0));
  return (
    <table className="w-full text-sm tabular-nums" data-testid="splits">
      <thead className="text-left text-xs text-fg-3">
        <tr><th className="py-1 font-normal">{t("running.detail.split")}</th><th className="py-1 font-normal">{t("running.detail.splitPace")}</th><th className="w-2/5 py-1 font-normal" aria-hidden /><th className="py-1 text-right font-normal">{t("running.detail.splitElevation")}</th></tr>
      </thead>
      <tbody className="divide-y divide-line">
        {splits.map((s, i) => {
          const pace = paces[i];
          const w = slowest > fastest ? 35 + ((slowest - pace) / (slowest - fastest)) * 65 : 100;
          return (
            <tr key={i}>
              <td className="py-1.5">{s.d === 1000 ? i + 1 : formatNumber(cumulative[i] / 1000, locale, 2)}</td>
              <td className="py-1.5">{formatPace(pace)}</td>
              <td className="py-1.5 pr-2"><span className={cn("block h-2 rounded-full", pace === fastest ? "bg-gold" : "bg-gold/45")} style={{ width: `${w}%` }} /></td>
              <td className="py-1.5 text-right text-fg-3">{s.e === null ? "–" : `${s.e > 0 ? "+" : ""}${s.e} m`}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

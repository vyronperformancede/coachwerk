import { redirect } from "next/navigation";
import Link from "next/link";
import { GymReminderCard } from "@/components/native/gym-reminder-card";
import { ChevronDown, Compass, History, Pencil, Play, Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { prescription } from "@/lib/workout/prescription";
import { circuitSummary, parseCircuits, plannedSeconds, type CircuitConfig } from "@/lib/workout/circuit";
import { ownTarget, parseOwnExercises } from "@/lib/workout/own-circuit";
import { exerciseName } from "@/lib/exercise-name";
import { circuitPresets } from "@/content/templates/circuits";
import { requireClient } from "@/server/auth";
import { isoDateInTz, loadTodayPlan } from "@/server/training";
import { recentPlanUpdate } from "@/server/plan-diff";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Alert, Badge, EmptyState } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { PendingSync } from "./pending-sync";
import { LocalOpenSession } from "./local-open-session";
import { pageMetadata } from "@/lib/page-meta";
import { loadOwnCycleSync } from "@/server/cycle-sync";
import { CyclePhaseCard } from "@/components/cycle/phase-card";
import { loadRecoveryState } from "@/server/recovery";
import { RecoveryCard } from "@/components/recovery/recovery-card";
import { comebackState } from "@/lib/workout/modes";
import { StartOptions } from "./start-options";
import { soreMuscles, type SorenessLevels } from "@/lib/compass/training";
import { loadEnabledFlags } from "@/server/flags";
import { pregnancyStatus } from "@/lib/everyday/pregnancy";
import { loadDeloadState } from "@/server/s-training";
import { DELOAD_WEIGHT_CUT } from "@/lib/workout/deload";
import { DeloadCard } from "@/components/s-training/deload-card";
import { OfflinePrepare } from "@/components/s-training/offline-prepare";

export const generateMetadata = () => pageMetadata("training");

export default async function ClientTrainingPage({ searchParams }: PageProps<"/kunde/training">) {
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date());

  const [today_, { data: open }, { data: recent }, cycle, recovery, { data: finished }] = await Promise.all([
    loadTodayPlan(clientId, today),
    supabase.from("workout_sessions").select("id, title, started_at").eq("client_id", clientId).in("status", ["in_progress", "paused"])
      .order("started_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("workout_sessions").select("id, title, finished_at").eq("client_id", clientId).eq("status", "completed")
      .order("finished_at", { ascending: false }).limit(3),
    loadOwnCycleSync(clientId, membership.organizationId, today),
    loadRecoveryState(clientId, today, { withFeel: true }),
    supabase.from("workout_sessions").select("finished_at").eq("client_id", clientId).eq("status", "completed")
      .not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(20),
  ]);
  // Siri „Starte mein Training“ (?start=heute): laufendes Training fortsetzen, sonst heutigen Plantag öffnen
  if ((await searchParams).start === "heute") {
    if (open) redirect(`/kunde/training/session?id=${open.id}`);
    const d = today_.todayDay;
    if (d && !d.is_rest && d.exercises.length > 0 && today_.assignment) redirect(`/kunde/training/session?day=${d.key}&assignment=${today_.assignment.id}`);
  }
  // Schwangerschafts-Modus (nur bei eingeschaltetem Schalter, Daten nur für die Person selbst)
  const pregnancy = (await loadEnabledFlags()).has("module.pregnancy")
    ? (await supabase.from("pregnancy_profiles").select("due_date").eq("client_id", clientId).maybeSingle()).data
    : null;
  const preg = pregnancy ? pregnancyStatus(pregnancy.due_date, today) : null;
  // M11: Hinweis auf geänderten Plan (letzte 14 Tage)
  const planUpdated = today_.assignment ? await recentPlanUpdate(today_.assignment.program_id) : null;
  // Comeback-Plan nach mind. 14 Tagen Pause (N5)
  const comeback = comebackState((finished ?? []).map((f) => f.finished_at!));
  // Zyklusbasiertes Training: nur mit eingeschalteter Anpassung und Einwilligung
  const cycleSync = cycle?.settings.adapt_training ? cycle : null;
  const lighterPct = cycleSync?.advice.lighterPct ?? 0;
  // Erholungsampel: gelb = Vorschlag, rot = Training startet automatisch leichter (abschaltbar in den Einstellungen)
  const rec = recovery?.result.light === "yellow" || recovery?.result.light === "red" ? recovery : null;
  const presetSlugs = [...new Set(circuitPresets.flatMap((p) => p.day.exercises.map((e) => e.slug)))];
  const [{ data: libRows }, { data: ownRows }] = await Promise.all([
    supabase.from("exercises").select("slug, name_de, name_en, name_tr").is("organization_id", null).in("slug", presetSlugs),
    supabase.from("client_circuits").select("id, name, config, exercises").eq("client_id", clientId).order("updated_at", { ascending: false }).limit(30),
  ]);
  const ownIds = [...new Set((ownRows ?? []).flatMap((o) => parseOwnExercises(o.exercises).map((e) => e.exercise_id)))];
  const { data: ownEx } = ownIds.length ? await supabase.from("exercises").select("id, name_de, name_en, name_tr").in("id", ownIds) : { data: [] as { id: string; name_de: string; name_en: string | null; name_tr: string | null }[] };
  const { assignment, todayIdx, todayDay } = today_;
  // Deload-Vorschlag bzw. laufende Entlastungswoche
  const deload = assignment ? await loadDeloadState(clientId, today, recovery?.logs ?? null) : null;
  // Muskelkater-Karte: Warnung, wenn der heutige Plan schmerzende Muskeln trifft
  let soreWarning: string | null = null;
  const todayIds = todayDay && !todayDay.is_rest ? [...new Set(todayDay.exercises.map((e) => e.exercise_id).filter(Boolean))] as string[] : [];
  if (todayIds.length) {
    const { data: sore } = await supabase.from("soreness_logs").select("levels").eq("client_id", clientId).eq("log_date", today).maybeSingle();
    const soreList = soreMuscles((sore?.levels ?? {}) as SorenessLevels);
    if (soreList.length) {
      const { data: mus } = await supabase.from("exercises").select("id, primary_muscle").in("id", todayIds);
      const hit = todayDay!.exercises.filter((e) => soreList.includes(mus?.find((m) => m.id === e.exercise_id)?.primary_muscle as never));
      if (hit.length) {
        const ms = [...new Set(hit.map((e) => mus!.find((m) => m.id === e.exercise_id)!.primary_muscle))];
        soreWarning = t("compass.soreness.warning", { muscles: ms.map((m) => t(`training.muscles.${m}` as MessageKey)).join(", "), exercises: hit.map((e) => e.name).join(", ") });
      }
    }
  }
  const plan = today_.plan ? { ...today_.plan, weekLabel: today_.plan.weekLabel ?? t("training.editor.week", { n: today_.plan.weekIndex + 1 }) } : null;

  const line = (c: CircuitConfig, secs: number | null, fallbackMin: number | null, count: number) => {
    const minutes = secs ? Math.round(secs / 60) : fallbackMin;
    return `${c.mode === "circuit" ? `${t("circuit.modes.circuit")} · ` : ""}${circuitSummary(t as never, c, count)}${minutes && c.mode === "circuit" ? ` · ${t("circuit.presets.minutes", { minutes })}` : ""}`;
  };
  const presetList = circuitPresets.flatMap((p) => {
    const c = p.day.circuits?.[0];
    if (!c) return [];
    const members = p.day.exercises.filter((e) => !e.group || e.group === c.key);
    const secs = plannedSeconds(c, members.map((e) => e.seconds ?? null));
    return [{
      id: p.id, name: p.day.name[locale], line: line(c, secs, p.template.minutes, members.length), notes: p.day.notes?.[locale] ?? "",
      items: members.map((e) => {
        const x = libRows?.find((l) => l.slug === e.slug);
        const reps = e.reps ? (e.reps[0] === e.reps[1] ? `${e.reps[0]}` : `${e.reps[0]}–${e.reps[1]}`) : null;
        return { name: x ? exerciseName(x, locale) : e.slug, target: e.seconds ? t("circuit.tracker.seconds", { seconds: e.seconds }) : reps ? t("circuit.tracker.reps", { reps }) : "" };
      }),
    }];
  });
  const ownList = (ownRows ?? []).flatMap((o) => {
    const c = parseCircuits([o.config])[0];
    if (!c) return [];
    const list = parseOwnExercises(o.exercises);
    const secs = plannedSeconds(c, list.map((e) => e.seconds));
    return [{
      id: o.id, name: o.name, line: line(c, secs, null, list.length),
      items: list.map((e) => {
        const x = ownEx?.find((y) => y.id === e.exercise_id);
        return { name: x ? exerciseName(x, locale) : "–", target: ownTarget(t, e) };
      }),
    }];
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("workout.title")}</h1>
        <div className="flex flex-wrap gap-1">
          <Link href="/kunde/training/kompass" className={buttonClasses("ghost", "sm")} data-testid="open-compass"><Compass className="size-4" aria-hidden />{t("compass.open")}</Link>
          <Link href="/kunde/training/verlauf" className={buttonClasses("ghost", "sm")}><History className="size-4" aria-hidden />{t("workout.history")}</Link>
        </div>
      </div>

      <PendingSync />

      <LocalOpenSession serverOpenId={open?.id ?? null} />

      {open && (
        <Alert tone="info">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{open.title} · {formatDateTime(open.started_at, locale)}</span>
            <ButtonLink href={`/kunde/training/session?id=${open.id}`} size="sm">{t("workout.continue")}</ButtonLink>
          </div>
        </Alert>
      )}

      {planUpdated && <Alert tone="info" data-testid="plan-update-banner">{t("coachTools.planDiff.banner", { date: formatDate(planUpdated, locale) })} <Link href="/kunde/training/aenderungen" className="font-medium text-gold hover:underline">{t("coachTools.planDiff.bannerLink")}</Link></Alert>}
      {preg && !preg.over && <Alert tone="info" data-testid="pregnancy-banner"><Link href="/kunde/schwangerschaft" className="hover:underline">{t("everyday.pregnancy.banner", { w: preg.weeks + 1 })}</Link></Alert>}

      {soreWarning && <Alert tone="warning" data-testid="sore-warning"><Link href="/kunde/training/kompass" className="hover:underline">{soreWarning}</Link></Alert>}

      {recovery && <RecoveryCard state={recovery} date={today} variant="compact" />}

      {cycleSync && <CyclePhaseCard state={cycleSync} variant="compact" />}

      {deload && <DeloadCard state={deload} pct={DELOAD_WEIGHT_CUT} />}

      <Card>
        <CardHeader title={t("workout.today")} description={assignment ? `${assignment.workout_programs?.name} · ${plan?.weekLabel ?? ""}` : undefined} />
        <CardBody>
          {!assignment || !plan ? (
            <EmptyState title={t(membership.kind === "personal" ? "workout.noPlanSelf" : "workout.noPlan")} />
          ) : !todayDay || todayDay.is_rest || todayDay.exercises.length === 0 ? (
            <p className="text-fg-2">{t("workout.restDay")}</p>
          ) : (
            <div className="space-y-4">
              {todayDay.name && <p className="font-medium text-gold">{todayDay.name}</p>}
              <ol className="space-y-2">
                {todayDay.exercises.map((e, i) => (
                  <li key={e.key} className="text-sm">
                    <p className="text-fg">{e.group_key && <span className="mr-1 font-semibold text-gold">{e.group_key}</span>}{i + 1}. {e.name}</p>
                    <p className="text-fg-3">{prescription(e, t)}</p>
                  </li>
                ))}
              </ol>
              {todayDay.circuits.map((c) => (
                <p key={c.key} className="text-sm text-gold">
                  {t("circuit.label", { key: c.key })}: {circuitSummary(t, c, todayDay.exercises.filter((e) => e.group_key === c.key).length)}
                </p>
              ))}
              {rec ? (() => {
                const base = `/kunde/training/session?day=${todayDay.key}&assignment=${assignment.id}`;
                const lighter = `${base}&leichter=${rec.adjust.pct}${rec.adjust.dropSets ? "&weniger=1" : ""}&grund=erholung`;
                return rec.adjust.auto ? (
                  <div className="space-y-2" data-testid="recovery-auto">
                    <ButtonLink href={lighter} size="lg" className="w-full"><Play className="size-5" aria-hidden />{t("workout.start")}</ButtonLink>
                    <p className="text-xs text-fg-3">{t("recovery.training.autoLighter", { pct: rec.adjust.pct })}</p>
                    <ButtonLink href={base} variant="secondary" className="w-full">{t("recovery.training.startNormal")}</ButtonLink>
                  </div>
                ) : (
                  <div className="space-y-2" data-testid="recovery-lighter">
                    <ButtonLink href={base} size="lg" className="w-full"><Play className="size-5" aria-hidden />{t("workout.start")}</ButtonLink>
                    <ButtonLink href={lighter} variant="secondary" className="w-full">{t("recovery.training.startLighter", { pct: rec.adjust.pct })}</ButtonLink>
                  </div>
                );
              })() : (
              <ButtonLink href={`/kunde/training/session?day=${todayDay.key}&assignment=${assignment.id}`} size="lg" className="w-full">
                <Play className="size-5" aria-hidden />{t("workout.start")}
              </ButtonLink>
              )}
              {deload?.kind === "active" && (
                <ButtonLink href={`/kunde/training/session?day=${todayDay.key}&assignment=${assignment.id}&normal=1`} variant="secondary" className="w-full">{t("sTraining.deload.startNormal")}</ButtonLink>
              )}
              {comeback && !rec && (
                <div className="space-y-2 rounded-lg border border-gold/40 bg-gold/5 p-3" data-testid="comeback-plan">
                  <p className="text-sm font-medium text-gold">{t("smart.training.comeback.title")}</p>
                  <p className="text-sm text-fg-2">{t("smart.training.comeback.lead", { days: comeback.pauseDays })}</p>
                  <p className="text-sm font-medium">{t("smart.training.comeback.step", { n: comeback.done + 1, total: comeback.total, pct: comeback.pct })}</p>
                  <p className="text-xs text-fg-3">{t("smart.training.comeback.steps")}</p>
                  <Link href={`/kunde/training/session?day=${todayDay.key}&assignment=${assignment.id}&comeback=1`} className={buttonClasses("primary", "md", "w-full")} data-testid="start-comeback">
                    <Play className="size-4" aria-hidden />{t("smart.training.comeback.start")}
                  </Link>
                </div>
              )}
              <StartOptions base={`/kunde/training/session?day=${todayDay.key}&assignment=${assignment.id}`} />
              {!rec && lighterPct > 0 && (
                <div className="space-y-1" data-testid="cycle-lighter">
                  <ButtonLink href={`/kunde/training/session?day=${todayDay.key}&assignment=${assignment.id}&leichter=${lighterPct}`} variant="secondary" className="w-full">
                    {t("cycleSync.lighterStart", { pct: lighterPct })}
                  </ButtonLink>
                  <p className="text-xs text-fg-3">{t("cycleSync.lighterHint", { pct: lighterPct })}</p>
                </div>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      {plan && (
        <Card>
          <CardHeader title={t("workout.upcoming")} />
          <ul className="divide-y divide-line">
            {[0, 1, 2, 3, 4, 5, 6].map((di) => {
              const d = plan.days.find((x) => x.day_index === di);
              const trainable = d && !d.is_rest && d.exercises.length > 0;
              return (
                <li key={di} className={cn("flex min-h-14 items-center justify-between gap-3 px-4", di === todayIdx && "bg-surface-2")}>
                  <div>
                    <p className="text-sm font-medium">{t(`training.weekdays.${di}` as MessageKey)}{di === todayIdx && <Badge tone="gold" className="ml-2">{t("workout.today")}</Badge>}</p>
                    <p className="text-xs text-fg-3">{trainable ? `${d.name || ""} ${d.name ? "·" : ""} ${d.exercises.length} ${t("nav.exercises")}` : t("training.editor.restDay")}</p>
                  </div>
                  {trainable && di !== todayIdx && assignment && (
                    <Link href={`/kunde/training/session?day=${d.key}&assignment=${assignment.id}`} className={buttonClasses("ghost", "sm")}>{t("workout.start")}</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <ButtonLink href="/kunde/training/session?free=1" variant="secondary">{t("workout.freeWorkout")}</ButtonLink>
        <ButtonLink href="/kunde/training/rekorde" variant="secondary">{t("workout.records")}</ButtonLink>
        <ButtonLink href="/kunde/training/timer" variant="secondary">{t("trainingTools.timer.open")}</ButtonLink>
        <ButtonLink href="/kunde/training/formcheck" variant="secondary">{t("formCheck.trainingLink")}</ButtonLink>
        <ButtonLink href="/kunde/laufen" variant="secondary">{t("running.trainingLink")}</ButtonLink>
        <ButtonLink href="/kunde/training/karte" variant="secondary">{t("gymTools.card.open")}</ButtonLink>
        <ButtonLink href="/kunde/training/geraete" variant="secondary">{t("gymTools.machines.title")}</ButtonLink>
        <ButtonLink href="/kunde/training/zeiten" variant="secondary">{t("sTraining.schedule.open")}</ButtonLink>
      </div>

      {plan && assignment && <OfflinePrepare clientId={clientId} />}
      <GymReminderCard />

      <Card data-testid="own-circuits">
        <CardHeader title={t("circuit.own.title")} description={t("circuit.own.listLead")} />
        {ownList.length > 0 && (
          <ul className="divide-y divide-line border-b border-line">
            {ownList.map((o) => (
              <li key={o.id}>
                <details className="group" data-testid="own-circuit-item">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
                    <div className="min-w-0">
                      <p className="text-sm font-medium [overflow-wrap:anywhere]">{o.name}</p>
                      <p className="text-xs text-fg-3">{o.line}</p>
                    </div>
                    <ChevronDown className="size-4 shrink-0 text-fg-3 transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="space-y-3 px-4 pb-4">
                    <ExerciseList items={o.items} />
                    <div className="grid grid-cols-2 gap-2">
                      <ButtonLink href={`/kunde/training/session?own=${o.id}`} size="sm"><Play className="size-4" aria-hidden />{t("circuit.presets.start")}</ButtonLink>
                      <ButtonLink href={`/kunde/training/zirkel/${o.id}`} size="sm" variant="secondary"><Pencil className="size-4" aria-hidden />{t("circuit.own.edit")}</ButtonLink>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        <CardBody>
          <ButtonLink href="/kunde/training/zirkel/neu" variant="secondary" className="w-full"><Plus className="size-4" aria-hidden />{t("circuit.own.new")}</ButtonLink>
        </CardBody>
      </Card>

      <Card data-testid="circuit-presets">
        <CardHeader title={t("circuit.presets.title")} description={t("circuit.presets.lead")} />
        <ul className="divide-y divide-line">
          {presetList.map((p) => (
            <li key={p.id}>
              <details className="group" data-testid="circuit-preset-item">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
                  <div className="min-w-0">
                    <p className="text-sm font-medium [overflow-wrap:anywhere]">{p.name}</p>
                    <p className="text-xs text-fg-3">{p.line}</p>
                  </div>
                  <ChevronDown className="size-4 shrink-0 text-fg-3 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="space-y-3 px-4 pb-4">
                  {p.notes && <p className="text-xs text-fg-2">{p.notes}</p>}
                  <ExerciseList items={p.items} />
                  <ButtonLink href={`/kunde/training/session?preset=${encodeURIComponent(p.id)}`} size="sm" className="w-full">
                    <Play className="size-4" aria-hidden />{t("circuit.presets.start")}
                  </ButtonLink>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Card>

      {!!recent?.length && (
        <Card>
          <CardHeader title={t("workout.history")} />
          <ul className="divide-y divide-line">
            {recent.map((s) => (
              <li key={s.id}>
                <Link href={`/kunde/training/verlauf/${s.id}`} className="flex min-h-12 items-center justify-between px-4 text-sm hover:bg-surface-2">
                  <span>{s.title}</span><span className="text-fg-3">{s.finished_at && formatDateTime(s.finished_at, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function ExerciseList({ items }: { items: { name: string; target: string }[] }) {
  return (
    <ol className="space-y-1 text-sm" data-testid="circuit-exercise-list">
      {items.map((it, i) => (
        <li key={i} className="flex justify-between gap-3">
          <span className="min-w-0 [overflow-wrap:anywhere]">{i + 1}. {it.name}</span>
          {it.target && <span className="shrink-0 text-fg-3 tabular-nums">{it.target}</span>}
        </li>
      ))}
    </ol>
  );
}

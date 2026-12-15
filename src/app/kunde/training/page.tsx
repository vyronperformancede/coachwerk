import Link from "next/link";
import { History, Play } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { prescription } from "@/lib/workout/prescription";
import { circuitSummary, plannedSeconds } from "@/lib/workout/circuit";
import { circuitPresets } from "@/content/templates/circuits";
import { requireClient } from "@/server/auth";
import { isoDateInTz, loadTodayPlan } from "@/server/training";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Alert, Badge, EmptyState } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { PendingSync } from "./pending-sync";
import { LocalOpenSession } from "./local-open-session";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("training");

export default async function ClientTrainingPage() {
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date());

  const [today_, { data: open }, { data: recent }] = await Promise.all([
    loadTodayPlan(clientId, today),
    supabase.from("workout_sessions").select("id, title, started_at").eq("client_id", clientId).in("status", ["in_progress", "paused"])
      .order("started_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("workout_sessions").select("id, title, finished_at").eq("client_id", clientId).eq("status", "completed")
      .order("finished_at", { ascending: false }).limit(3),
  ]);
  const { assignment, todayIdx, todayDay } = today_;
  const plan = today_.plan ? { ...today_.plan, weekLabel: today_.plan.weekLabel ?? t("training.editor.week", { n: today_.plan.weekIndex + 1 }) } : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("workout.title")}</h1>
        <Link href="/kunde/training/verlauf" className={buttonClasses("ghost", "sm")}><History className="size-4" aria-hidden />{t("workout.history")}</Link>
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
              <ButtonLink href={`/kunde/training/session?day=${todayDay.key}&assignment=${assignment.id}`} size="lg" className="w-full">
                <Play className="size-5" aria-hidden />{t("workout.start")}
              </ButtonLink>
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
        <ButtonLink href="/kunde/laufen" variant="secondary">{t("running.trainingLink")}</ButtonLink>
      </div>

      <Card data-testid="circuit-presets">
        <CardHeader title={t("circuit.presets.title")} description={t("circuit.presets.lead")} />
        <ul className="divide-y divide-line">
          {circuitPresets.map((p) => {
            const c = p.day.circuits?.[0];
            const secs = c ? plannedSeconds(c, p.day.exercises.filter((e) => e.group === c.key).map((e) => e.seconds ?? null)) : null;
            const minutes = secs ? Math.round(secs / 60) : p.template.minutes;
            return (
              <li key={p.id} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium [overflow-wrap:anywhere]">{p.day.name[locale]}</p>
                  <p className="text-xs text-fg-3">
                    {c ? `${c.mode === "circuit" ? `${t("circuit.modes.circuit")} · ` : ""}${circuitSummary(t as never, c, p.day.exercises.length)} · ` : ""}{t("circuit.presets.minutes", { minutes })}
                  </p>
                </div>
                <Link href={`/kunde/training/session?preset=${encodeURIComponent(p.id)}`} className={buttonClasses("secondary", "sm")}>
                  <Play className="size-4" aria-hidden />{t("circuit.presets.start")}
                </Link>
              </li>
            );
          })}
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

import type { Metadata } from "next";
import Link from "next/link";
import { History, Play } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { prescription } from "@/lib/workout/prescription";
import { requireClient } from "@/server/auth";
import { isoDateInTz, loadVersionStructure, programWeekFor, weekdayIndex } from "@/server/training";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Alert, Badge, EmptyState } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { PendingSync } from "./pending-sync";

export const metadata: Metadata = { title: "Training" };

export default async function ClientTrainingPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const today = isoDateInTz(new Date());

  const [{ data: assignments }, { data: open }, { data: recent }] = await Promise.all([
    supabase.from("program_assignments").select("id, program_id, start_date, end_date, repeat, status, workout_programs(name)")
      .eq("client_id", clientId).in("status", ["active", "scheduled"]).lte("start_date", today).order("start_date", { ascending: false }),
    supabase.from("workout_sessions").select("id, title, started_at").eq("client_id", clientId).in("status", ["in_progress", "paused"])
      .order("started_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("workout_sessions").select("id, title, finished_at").eq("client_id", clientId).eq("status", "completed")
      .order("finished_at", { ascending: false }).limit(3),
  ]);

  const assignment = (assignments ?? []).find((a) => !a.end_date || a.end_date >= today);
  let plan: { weekIndex: number; weekLabel: string; days: Awaited<ReturnType<typeof loadVersionStructure>>[number]["days"] } | null = null;
  if (assignment) {
    const { data: versionId } = await supabase.rpc("program_version_on", { p_program: assignment.program_id, p_date: today });
    if (versionId) {
      const weeks = await loadVersionStructure(versionId);
      const wi = programWeekFor(assignment.start_date, today, weeks.length, assignment.repeat);
      if (wi !== null) plan = { weekIndex: wi, weekLabel: weeks[wi].label || t("training.editor.week", { n: wi + 1 }), days: weeks[wi].days };
    }
  }
  const todayIdx = weekdayIndex(today);
  const todayDay = plan?.days.find((d) => d.day_index === todayIdx);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("workout.title")}</h1>
        <Link href="/kunde/training/verlauf" className={buttonClasses("ghost", "sm")}><History className="size-4" aria-hidden />{t("workout.history")}</Link>
      </div>

      <PendingSync />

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
            <EmptyState title={t("workout.noPlan")} />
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
      </div>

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

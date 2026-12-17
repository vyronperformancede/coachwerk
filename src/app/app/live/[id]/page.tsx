import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { isoDateInTz, loadTodayPlan } from "@/server/training";
import { prescription } from "@/lib/workout/prescription";
import { sessionStats, type TrackerExercise, type TrackerState } from "@/lib/workout/tracker-model";
import type { LiveState, PlanDayOption } from "@/lib/workout/live-model";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { LiveTracker } from "./tracker";
import { pageMetadata } from "@/lib/page-meta";
import { snapshotExerciseName } from "@/lib/exercise-name";

export const generateMetadata = () => pageMetadata("liveTraining");

const n = (v: number | string | null) => (v === null ? null : Number(v));
/** Postgres liefert "+00:00"; das Sync-Schema erwartet ISO mit "Z". */
const iso = <T extends string | null>(v: T) => (v === null ? null : new Date(v).toISOString()) as T;

export default async function LiveSessionPage({ params }: PageProps<"/app/live/[id]">) {
  await requirePermission("training.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: live } = await supabase.from("live_sessions").select("id, title, status, started_at, finished_at, notes, group_id, updated_at").eq("id", id).maybeSingle();
  if (!live) notFound();
  const { data: sessions } = await supabase.from("workout_sessions")
    .select("id, client_id, assignment_id, workout_day_id, title, status, started_at, finished_at, paused_seconds, perceived_exertion, notes, updated_at, clients(first_name, last_name)")
    .eq("live_session_id", id).order("created_at");
  const ids = (sessions ?? []).map((s) => s.id);
  const { data: sets } = ids.length
    ? await supabase.from("workout_sets").select("*").in("session_id", ids).order("exercise_order").order("set_index")
    : { data: [] as never[] };
  const exIds = [...new Set((sets ?? []).map((s) => s.exercise_id).filter((x): x is string => !!x))];
  const { data: exInfo } = exIds.length ? await supabase.from("exercises").select("id, name_de, name_en, name_tr, measure").in("id", exIds) : { data: [] as { id: string; name_de: string; name_en: string | null; name_tr: string | null; measure: string }[] };

  const athletes = (sessions ?? []).map((s) => {
    const exercises: TrackerExercise[] = [];
    for (const row of (sets ?? []).filter((x) => x.session_id === s.id)) {
      const ex = exercises[row.exercise_order] ??= {
        key: `${row.exercise_order}-${row.exercise_id ?? row.exercise_name}`, exercise_id: row.exercise_id, name: snapshotExerciseName(row.exercise_name, exInfo?.find((x) => x.id === row.exercise_id), locale),
        measure: exInfo?.find((x) => x.id === row.exercise_id)?.measure ?? "reps_weight", planned_exercise_id: row.planned_exercise_id,
        group_key: "", rest_seconds: null, target: "", notes: "", skipped: false, sets: [],
      };
      ex.sets.push({ id: row.id, set_type: row.set_type, weight_kg: n(row.weight_kg), reps: row.reps, rpe: n(row.rpe), rir: row.rir,
        duration_seconds: row.duration_seconds, distance_m: row.distance_m, completed: row.completed, completed_at: iso(row.completed_at) });
    }
    const tracker: TrackerState = {
      id: s.id, assignment_id: s.assignment_id, workout_day_id: s.workout_day_id, title: s.title, status: s.status as TrackerState["status"],
      started_at: iso(s.started_at), finished_at: iso(s.finished_at), paused_seconds: s.paused_seconds, paused_at: null, perceived_exertion: s.perceived_exertion,
      notes: s.notes ?? "", exercises: exercises.filter(Boolean), deletedSetIds: [], updatedAt: Date.parse(s.updated_at), syncedAt: Date.parse(s.updated_at),
    };
    return { client_id: s.client_id, name: `${s.clients?.first_name ?? ""} ${s.clients?.last_name ?? ""}`.trim(), tracker };
  });

  if (live.status !== "in_progress") {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Link href="/app/live" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("live.title")}</Link>
        <PageHeader title={live.title} description={`${formatDateTime(live.started_at, locale)}${live.finished_at ? ` – ${formatDateTime(live.finished_at, locale)}` : ""}`}
          actions={<Badge tone={live.status === "completed" ? "success" : "neutral"}>{t(`live.statuses.${live.status}` as MessageKey)}</Badge>} />
        {live.notes && <Card><CardBody><p className="whitespace-pre-wrap text-sm">{live.notes}</p></CardBody></Card>}
        <div className="grid gap-4 md:grid-cols-2" data-testid="live-summary">
          {athletes.map((a) => {
            const st = sessionStats(a.tracker);
            return (
              <Card key={a.client_id}>
                <CardHeader title={a.name} action={<Link href={`/app/kunden/${a.client_id}`} className="text-sm text-gold hover:underline">{t("live.openClient")}</Link>} />
                <CardBody className="space-y-2 text-sm">
                  <p>{t("live.summaryStats", { sets: st.sets, reps: st.reps, volume: st.volume })}</p>
                  <ul className="space-y-1">
                    {a.tracker.exercises.map((e) => (
                      <li key={e.key}><span className="font-medium">{e.name}</span>{": "}
                        {e.sets.filter((s) => s.completed).map((s) => `${s.weight_kg ?? "–"} kg × ${s.reps ?? "–"}`).join(", ") || t("live.noSets")}</li>
                    ))}
                  </ul>
                  {a.tracker.notes && <p className="whitespace-pre-wrap text-fg-2">{a.tracker.notes}</p>}
                </CardBody>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }

  // Plan-Tage der aktuellen Woche je Athlet (aus dem zugewiesenen Programm)
  const today = isoDateInTz(new Date());
  const planDays: Record<string, PlanDayOption[]> = {};
  for (const a of athletes) {
    const { plan } = await loadTodayPlan(a.client_id, today);
    planDays[a.client_id] = (plan?.days ?? []).filter((d) => !d.is_rest && d.exercises.length).map((d) => ({
      key: d.key,
      label: d.name || t(`training.weekdays.${d.day_index}` as MessageKey),
      exercises: d.exercises.map((e) => ({
        planned_id: e.key, exercise_id: e.exercise_id, name: e.name, measure: e.measure, group_key: e.group_key, rest_seconds: e.rest_seconds,
        target: prescription({ ...e }, t), notes: e.notes, set_type: e.set_type, sets: e.sets, warmup_sets: e.warmup_sets,
        reps: e.reps_max ?? e.reps_min, weight_kg: e.weight_kg, duration_seconds: e.duration_seconds, distance_m: e.distance_m,
      })),
    }));
  }
  const initial: LiveState = {
    id: live.id, title: live.title, status: "in_progress", started_at: iso(live.started_at), finished_at: null, notes: live.notes ?? "",
    group_id: live.group_id, athletes, updatedAt: Date.parse(live.updated_at), syncedAt: Date.parse(live.updated_at),
  };
  return <LiveTracker initial={initial} planDays={planDays} />;
}

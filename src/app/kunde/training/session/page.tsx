import { notFound } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { prescription } from "@/lib/workout/prescription";
import { librarySlug } from "@/lib/training/muscle-images";
import type { KnownRecords, TrackerExercise, TrackerState } from "@/lib/workout/tracker-model";
import { requireClient } from "@/server/auth";
import { loadExerciseVideos } from "@/server/exercise-videos";
import { WorkoutTracker, type PreviousPerformance } from "./tracker";
import { pageMetadata } from "@/lib/page-meta";
import { exerciseName, snapshotExerciseName } from "@/lib/exercise-name";

export const generateMetadata = () => pageMetadata("training");

const uuid = z.string().uuid();
const n = (v: number | string | null) => (v === null ? null : Number(v));

export default async function SessionPage({ searchParams }: PageProps<"/kunde/training/session">) {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();

  const sessionId = uuid.safeParse(sp.id);
  const dayId = uuid.safeParse(sp.day);
  const assignmentId = uuid.safeParse(sp.assignment);

  let serverState: TrackerState | null = null;
  let template: Omit<TrackerState, "id" | "started_at" | "updatedAt"> | null = null;

  if (sessionId.success) {
    const { data: s } = await supabase.from("workout_sessions").select("*").eq("id", sessionId.data).eq("client_id", clientId).maybeSingle();
    if (s) {
      const { data: sets } = await supabase.from("workout_sets").select("*").eq("session_id", s.id).order("exercise_order").order("set_index");
      const plannedIds = [...new Set((sets ?? []).map((x) => x.planned_exercise_id).filter((x): x is string => !!x))];
      const { data: planned } = plannedIds.length
        ? await supabase.from("workout_exercises").select("*").in("id", plannedIds)
        : { data: [] as never[] };
      const { data: exInfo } = await supabase.from("exercises").select("id, name_de, name_en, measure, slug, organization_id").in("id", [...new Set((sets ?? []).map((x) => x.exercise_id).filter((x): x is string => !!x))]);
      const exercises: TrackerExercise[] = [];
      for (const row of sets ?? []) {
        let ex = exercises[row.exercise_order];
        if (!ex) {
          const p = planned?.find((x) => x.id === row.planned_exercise_id);
          const info = exInfo?.find((x) => x.id === row.exercise_id);
          ex = exercises[row.exercise_order] = {
            key: `${row.exercise_order}-${row.exercise_id ?? row.exercise_name}`,
            exercise_id: row.exercise_id,
            name: snapshotExerciseName(row.exercise_name, info, locale),
            measure: info?.measure ?? "reps_weight",
            slug: info ? librarySlug(info) : null,
            planned_exercise_id: row.planned_exercise_id,
            group_key: p?.group_key ?? "",
            rest_seconds: p?.rest_seconds ?? null,
            target: p ? prescription({ ...p, weight_kg: n(p.weight_kg), rpe: n(p.rpe), tempo: p.tempo ?? "" }, t) : "",
            notes: p?.notes ?? "",
            skipped: false,
            sets: [],
          };
        }
        ex.sets.push({
          id: row.id, set_type: row.set_type, weight_kg: n(row.weight_kg), reps: row.reps, rpe: n(row.rpe), rir: row.rir,
          duration_seconds: row.duration_seconds, distance_m: row.distance_m, completed: row.completed, completed_at: row.completed_at,
        });
      }
      serverState = {
        id: s.id, assignment_id: s.assignment_id, workout_day_id: s.workout_day_id, title: s.title, status: s.status as TrackerState["status"],
        started_at: s.started_at, finished_at: s.finished_at, paused_seconds: s.paused_seconds, paused_at: null,
        perceived_exertion: s.perceived_exertion, notes: s.notes ?? "", exercises: exercises.filter(Boolean), deletedSetIds: [],
        updatedAt: Date.parse(s.updated_at), syncedAt: Date.parse(s.updated_at),
      };
      if (s.status === "completed") serverState.status = "completed";
    }
  } else if (dayId.success) {
    const { data: day } = await supabase
      .from("workout_days")
      .select("id, name, day_index, workout_exercises(*, exercises(name_de, name_en, measure, slug, organization_id))")
      .eq("id", dayId.data)
      .maybeSingle();
    if (!day) notFound();
    const exercises: TrackerExercise[] = [...(day.workout_exercises ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((p, i) => {
        const presc = { ...p, weight_kg: n(p.weight_kg), rpe: n(p.rpe), tempo: p.tempo ?? "" };
        const mk = (set_type: TrackerExercise["sets"][number]["set_type"]) => ({
          id: crypto.randomUUID(), set_type, weight_kg: set_type === "warmup" ? null : presc.weight_kg,
          reps: set_type === "warmup" ? null : (p.reps_max ?? p.reps_min), rpe: null, rir: null,
          duration_seconds: p.duration_seconds, distance_m: p.distance_m, completed: false, completed_at: null,
        });
        return {
          key: `${i}-${p.id}`, exercise_id: p.exercise_id, name: exerciseName(p.exercises, locale), measure: p.exercises?.measure ?? "reps_weight",
          slug: p.exercises ? librarySlug(p.exercises) : null,
          planned_exercise_id: p.id, group_key: p.group_key ?? "", rest_seconds: p.rest_seconds, target: prescription(presc, t), notes: p.notes ?? "",
          skipped: false,
          sets: [...Array.from({ length: p.warmup_sets }, () => mk("warmup")), ...Array.from({ length: p.sets }, () => mk(p.set_type))],
        };
      });
    template = {
      assignment_id: assignmentId.success ? assignmentId.data : null, workout_day_id: day.id,
      title: (day.name || t(`training.weekdays.${day.day_index}` as MessageKey)).slice(0, 120),
      status: "in_progress", finished_at: null, paused_seconds: 0, paused_at: null, perceived_exertion: null, notes: "",
      exercises, deletedSetIds: [], syncedAt: null,
    };
  } else {
    template = {
      assignment_id: null, workout_day_id: null, title: t("workout.freeWorkout"), status: "in_progress", finished_at: null,
      paused_seconds: 0, paused_at: null, perceived_exertion: null, notes: "", exercises: [], deletedSetIds: [], syncedAt: null,
    };
  }

  const exerciseIds = [...new Set((serverState ?? template)?.exercises.map((e) => e.exercise_id).filter((x): x is string => !!x) ?? [])];
  const previous: PreviousPerformance = {};
  const records: KnownRecords = {};
  if (exerciseIds.length) {
    const [{ data: prevSets }, { data: prs }] = await Promise.all([
      supabase.from("workout_sets").select("exercise_id, session_id, set_index, weight_kg, reps, duration_seconds, distance_m, set_type, completed_at")
        .eq("client_id", clientId).in("exercise_id", exerciseIds).eq("completed", true).neq("set_type", "warmup")
        .neq("session_id", sessionId.success ? sessionId.data : "00000000-0000-0000-0000-000000000000")
        .order("completed_at", { ascending: false }).limit(300),
      supabase.from("personal_records").select("exercise_id, kind, value").eq("client_id", clientId).in("exercise_id", exerciseIds),
    ]);
    for (const s of prevSets ?? []) {
      if (!s.exercise_id) continue;
      const cur = previous[s.exercise_id];
      if (cur && cur.session !== s.session_id) continue;
      const entry = cur ?? (previous[s.exercise_id] = { session: s.session_id, sets: [] });
      entry.sets.push({ set_index: s.set_index, weight_kg: n(s.weight_kg), reps: s.reps, duration_seconds: s.duration_seconds, distance_m: s.distance_m });
    }
    for (const p of Object.values(previous)) p.sets.sort((a, b) => a.set_index - b.set_index);
    for (const r of prs ?? []) {
      const k = r.kind as "e1rm" | "max_weight" | "max_reps";
      if (k === "e1rm" || k === "max_weight" || k === "max_reps") (records[r.exercise_id] ??= {})[k] = Number(r.value);
    }
  }

  const videos = await loadExerciseVideos(supabase, exerciseIds);

  return (
    <WorkoutTracker
      videos={videos}
      sessionId={sessionId.success ? sessionId.data : null}
      serverState={serverState}
      template={template}
      previous={previous}
      records={records}
    />
  );
}

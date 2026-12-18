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
import { parseCircuitResults, parseCircuits, type CircuitConfig } from "@/lib/workout/circuit";
import { circuitPreset } from "@/content/templates/circuits";
import { parseOwnExercises } from "@/lib/workout/own-circuit";
import type { TrackerCircuit } from "@/lib/workout/tracker-model";
import { lighterWeight } from "@/lib/cycle/phase";
import { adjustedSets, LIGHTER_STEPS } from "@/lib/recovery/score";
import { limitHits, soreMuscles, type SorenessLevels } from "@/lib/compass/training";
import { isoDateInTz } from "@/server/training";
import { comebackState, GHOST_WEEKS, parseTravelEquipment, pickTravelSwap, shortWorkout, type GhostWeeks } from "@/lib/workout/modes";

export const generateMetadata = () => pageMetadata("training");

const uuid = z.string().uuid();
const toTracker = (list: CircuitConfig[]): TrackerCircuit[] => list.map((c) => ({ ...c, run: null, result: null }));
const n = (v: number | string | null) => (v === null ? null : Number(v));

export default async function SessionPage({ searchParams }: PageProps<"/kunde/training/session">) {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();

  const sessionId = uuid.safeParse(sp.id);
  const dayId = uuid.safeParse(sp.day);
  const assignmentId = uuid.safeParse(sp.assignment);
  const preset = typeof sp.preset === "string" && !dayId.success && !sessionId.success ? circuitPreset(sp.preset) : null;
  const ownId = !dayId.success && !sessionId.success && !preset ? uuid.safeParse(sp.own) : null;
  // „Leichter starten“ (Zyklus oder Erholungsampel): nur feste Stufen, nur beim Start eines Plantags
  const lighter = dayId.success ? (LIGHTER_STEPS.find((p) => sp.leichter === String(p)) ?? 0) : 0;
  const dropSets = lighter && sp.weniger === "1" ? 1 : 0;
  const byRecovery = lighter > 0 && sp.grund === "erholung";
  // Trainings-Modi (nur beim Start eines Plantags): 15 Minuten, Comeback nach Pause, Reise-Modus
  const short = dayId.success && sp.kurz === "1";
  const travel = dayId.success ? parseTravelEquipment(sp.geraete) : null;
  let comeback: ReturnType<typeof comebackState> = null;
  if (dayId.success && !lighter && sp.comeback === "1") {
    const { data: done } = await supabase.from("workout_sessions").select("finished_at").eq("client_id", clientId).eq("status", "completed")
      .not("finished_at", "is", null).order("finished_at", { ascending: false }).limit(20);
    comeback = comebackState((done ?? []).map((d) => d.finished_at!));
  }
  const weightCut = lighter || comeback?.pct || 0;
  const notices: string[] = [];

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
      const { data: dayRow } = s.workout_day_id
        ? await supabase.from("workout_days").select("circuits").eq("id", s.workout_day_id).maybeSingle()
        : { data: null };
      const results = parseCircuitResults(s.circuit_results);
      // Zirkel aus dem Plan; frei gebildete Zirkel sind nur lokal bekannt (Ergebnis bleibt erhalten)
      const circuits = toTracker(parseCircuits(dayRow?.circuits)).map((c) => ({ ...c, result: results.find((r) => r.key === c.key) ?? null }));
      const { data: exInfo } = await supabase.from("exercises").select("id, name_de, name_en, name_tr, measure, slug, organization_id").in("id", [...new Set((sets ?? []).map((x) => x.exercise_id).filter((x): x is string => !!x))]);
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
            work_seconds: p?.group_key && circuits.some((c) => c.key === p.group_key) ? p.duration_seconds : null,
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
        perceived_exertion: s.perceived_exertion, notes: s.notes ?? "", exercises: exercises.filter(Boolean), circuits, deletedSetIds: [],
        updatedAt: Date.parse(s.updated_at), syncedAt: Date.parse(s.updated_at),
      };
      if (s.status === "completed") serverState.status = "completed";
    }
  } else if (dayId.success) {
    const { data: day } = await supabase
      .from("workout_days")
      .select("id, name, day_index, circuits, workout_exercises(*, exercises(id, name_de, name_en, name_tr, measure, slug, organization_id, equipment, primary_muscle, difficulty))")
      .eq("id", dayId.data)
      .maybeSingle();
    if (!day) notFound();
    const circuits = parseCircuits(day.circuits);
    const exercises: TrackerExercise[] = [...(day.workout_exercises ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((p, i) => {
        const circuit = p.group_key ? circuits.find((c) => c.key === p.group_key) : undefined;
        const presc = { ...p, weight_kg: n(p.weight_kg), rpe: n(p.rpe), tempo: p.tempo ?? "" };
        const mk = (set_type: TrackerExercise["sets"][number]["set_type"]) => ({
          id: crypto.randomUUID(), set_type, weight_kg: set_type === "warmup" ? null : lighterWeight(presc.weight_kg, weightCut),
          reps: set_type === "warmup" ? null : (p.reps_max ?? p.reps_min), rpe: null, rir: null,
          duration_seconds: p.duration_seconds, distance_m: p.distance_m, completed: false, completed_at: null,
        });
        return {
          key: `${i}-${p.id}`, exercise_id: p.exercise_id, name: exerciseName(p.exercises, locale), measure: p.exercises?.measure ?? "reps_weight",
          slug: p.exercises ? librarySlug(p.exercises) : null,
          planned_exercise_id: p.id, group_key: p.group_key ?? "", rest_seconds: p.rest_seconds, target: prescription(presc, t), notes: p.notes ?? "",
          work_seconds: circuit ? p.duration_seconds : null,
          skipped: false,
          // Zirkel: ein Satz je Runde (AMRAP: Runden kommen beim Training dazu), keine Aufwärmsätze
          sets: circuit
            ? Array.from({ length: circuit.mode === "amrap" ? 1 : circuit.rounds }, () => mk(p.set_type === "warmup" ? "work" : p.set_type))
            : [...Array.from({ length: p.warmup_sets }, () => mk("warmup")), ...Array.from({ length: adjustedSets(p.sets, dropSets) }, () => mk(p.set_type))],
        };
      });
    let dayExercises = exercises;
    let dayCircuits = toTracker(circuits);
    if (travel) {
      // Reise-Modus: Übungen mit fehlendem Gerät durch Bibliotheksübungen für denselben Muskel ersetzen
      const planned = [...(day.workout_exercises ?? [])];
      const infoOf = (e: TrackerExercise) => planned.find((p) => p.id === e.planned_exercise_id)?.exercises ?? null;
      const muscles = [...new Set(dayExercises.map(infoOf).filter((x) => x && !travel.includes(x.equipment as never)).map((x) => x!.primary_muscle))];
      const { data: pool } = muscles.length
        ? await supabase.from("exercises").select("id, slug, name_de, name_en, name_tr, measure, organization_id, equipment, primary_muscle, difficulty")
          .is("organization_id", null).is("archived_at", null).in("equipment", travel).in("primary_muscle", muscles).limit(400)
        : { data: [] as never[] };
      const candidates = (pool ?? []).map((x) => ({ ...x, name: exerciseName(x, locale) }));
      let swapped = 0;
      dayExercises = dayExercises.map((e) => {
        const info = infoOf(e);
        const hit = info ? pickTravelSwap(info, travel, candidates) : null;
        if (!hit) return e;
        swapped++;
        const row = candidates.find((c) => c.id === hit.id)!;
        return {
          ...e, exercise_id: row.id, name: row.name, measure: row.measure, slug: librarySlug(row), original_name: e.name,
          sets: e.sets.map((s) => ({ ...s, weight_kg: null })),
        };
      });
      notices.push(swapped ? t("smart.training.travel.notice", { n: swapped }) : t("smart.training.travel.noticeNone"));
    }
    if (short) {
      const r = shortWorkout(dayExercises, dayCircuits);
      dayExercises = r.exercises;
      dayCircuits = r.circuits;
      notices.push(t("smart.training.short.notice", { n: dayExercises.length }));
    }
    if (comeback) notices.push(t("smart.training.comeback.notice", { n: comeback.done + 1, total: comeback.total, pct: comeback.pct }));
    template = {
      assignment_id: assignmentId.success ? assignmentId.data : null, workout_day_id: day.id,
      title: (day.name || t(`training.weekdays.${day.day_index}` as MessageKey)).slice(0, 120),
      status: "in_progress", finished_at: null, paused_seconds: 0, paused_at: null, perceived_exertion: null, notes: "",
      exercises: dayExercises, circuits: dayCircuits, deletedSetIds: [], syncedAt: null,
    };
  } else if (preset) {
    // Zirkel-Vorlage als freies Training (z. B. für Selbst-Tracker ohne Plan)
    const { data: lib } = await supabase.from("exercises").select("id, slug, name_de, name_en, name_tr, measure, organization_id")
      .is("organization_id", null).in("slug", preset.day.exercises.map((e) => e.slug));
    const exercises: TrackerExercise[] = preset.day.exercises.flatMap((e, i) => {
      const x = lib?.find((l) => l.slug === e.slug);
      if (!x) return [];
      const circuit = preset.day.circuits?.find((c) => c.key === e.group);
      const reps = e.reps?.[1] ?? e.reps?.[0] ?? null;
      const presc = { sets: e.sets, reps_min: e.reps?.[0] ?? null, reps_max: e.reps?.[1] ?? null, duration_seconds: e.seconds ?? null, distance_m: null, weight_kg: null, rest_seconds: e.rest ?? null, rpe: e.rpe ?? null, rir: e.rir ?? null, tempo: "", warmup_sets: 0 };
      return [{
        key: `${i}-${x.id}`, exercise_id: x.id, name: exerciseName(x, locale), measure: x.measure, slug: librarySlug(x),
        planned_exercise_id: null, group_key: e.group ?? "", work_seconds: circuit ? (e.seconds ?? null) : null, rest_seconds: e.rest ?? null,
        target: prescription(presc, t), notes: e.note?.[locale] ?? "", skipped: false,
        sets: Array.from({ length: circuit ? (circuit.mode === "amrap" ? 1 : circuit.rounds) : e.sets }, () => ({
          id: crypto.randomUUID(), set_type: "work" as const, weight_kg: null, reps, rpe: null, rir: null,
          duration_seconds: e.seconds ?? null, distance_m: null, completed: false, completed_at: null,
        })),
      }];
    });
    template = {
      assignment_id: null, workout_day_id: null, title: preset.day.name[locale].slice(0, 120), status: "in_progress", finished_at: null,
      paused_seconds: 0, paused_at: null, perceived_exertion: null, notes: "", exercises, circuits: toTracker(preset.day.circuits ?? []), deletedSetIds: [], syncedAt: null,
    };
  } else if (ownId?.success) {
    // Eigener, gespeicherter Zirkel als freies Training
    const { data: own } = await supabase.from("client_circuits").select("name, config, exercises").eq("id", ownId.data).eq("client_id", clientId).maybeSingle();
    const config = parseCircuits([own?.config])[0];
    if (!own || !config) notFound();
    const list = parseOwnExercises(own.exercises);
    const { data: lib } = await supabase.from("exercises").select("id, slug, name_de, name_en, name_tr, measure, organization_id").in("id", list.map((e) => e.exercise_id));
    const exercises: TrackerExercise[] = list.flatMap((e, i) => {
      const x = lib?.find((l) => l.id === e.exercise_id);
      if (!x) return [];
      const presc = { sets: config.rounds, reps_min: e.reps, reps_max: e.reps, duration_seconds: e.seconds, distance_m: null, weight_kg: null, rest_seconds: null, rpe: null, rir: null, tempo: "", warmup_sets: 0 };
      return [{
        key: `${i}-${x.id}`, exercise_id: x.id, name: exerciseName(x, locale), measure: x.measure, slug: librarySlug(x),
        planned_exercise_id: null, group_key: "A", work_seconds: e.seconds, rest_seconds: null,
        target: prescription(presc, t), notes: "", skipped: false,
        sets: Array.from({ length: config.mode === "amrap" ? 1 : config.rounds }, () => ({
          id: crypto.randomUUID(), set_type: "work" as const, weight_kg: null, reps: e.reps, rpe: null, rir: null,
          duration_seconds: e.seconds, distance_m: null, completed: false, completed_at: null,
        })),
      }];
    });
    template = {
      assignment_id: null, workout_day_id: null, title: own.name.slice(0, 120), status: "in_progress", finished_at: null,
      paused_seconds: 0, paused_at: null, perceived_exertion: null, notes: "", exercises, circuits: toTracker([config]), deletedSetIds: [], syncedAt: null,
    };
  } else {
    template = {
      assignment_id: null, workout_day_id: null, title: t("workout.freeWorkout"), status: "in_progress", finished_at: null,
      // Zeit läuft erst ab „Start“ oder dem ersten abgehakten Satz
      not_started: true,
      paused_seconds: 0, paused_at: null, perceived_exertion: null, notes: "", exercises: [], deletedSetIds: [], syncedAt: null,
    };
  }

  const exerciseIds = [...new Set((serverState ?? template)?.exercises.map((e) => e.exercise_id).filter((x): x is string => !!x) ?? [])];
  const previous: PreviousPerformance = {};
  const records: KnownRecords = {};
  const ghosts: Partial<Record<GhostWeeks, PreviousPerformance>> = {};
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
    // „Gegen mein früheres Ich“: letztes Training je Übung vor 4, 8 und 12 Wochen
    const nowMs = new Date().getTime();
    const ghostRows = await Promise.all(GHOST_WEEKS.map((w) =>
      supabase.from("workout_sets").select("exercise_id, session_id, set_index, weight_kg, reps, duration_seconds, distance_m")
        .eq("client_id", clientId).in("exercise_id", exerciseIds).eq("completed", true).neq("set_type", "warmup")
        .lte("completed_at", new Date(nowMs - w * 7 * 86_400_000).toISOString())
        .order("completed_at", { ascending: false }).limit(300)));
    GHOST_WEEKS.forEach((w, i) => {
      const map: PreviousPerformance = {};
      for (const s of ghostRows[i].data ?? []) {
        if (!s.exercise_id) continue;
        const cur = map[s.exercise_id];
        if (cur && cur.session !== s.session_id) continue;
        (cur ?? (map[s.exercise_id] = { session: s.session_id, sets: [] })).sets
          .push({ set_index: s.set_index, weight_kg: n(s.weight_kg), reps: s.reps, duration_seconds: s.duration_seconds, distance_m: s.distance_m });
      }
      for (const p of Object.values(map)) p.sets.sort((a, b) => a.set_index - b.set_index);
      ghosts[w] = map;
    });
    for (const r of prs ?? []) {
      const k = r.kind as "e1rm" | "max_weight" | "max_reps";
      if (k === "e1rm" || k === "max_weight" || k === "max_reps") (records[r.exercise_id] ??= {})[k] = Number(r.value);
    }
  }

  const videos = await loadExerciseVideos(supabase, exerciseIds);

  // Reha-Modus und Muskelkater-Karte: Hinweis bei Übungen, die eingetragene Bereiche oder heute schmerzende Muskeln belasten
  const warnings: Record<string, string> = {};
  if (exerciseIds.length && !(serverState && serverState.status === "completed")) {
    const [{ data: lim }, { data: sore }, { data: muscles }] = await Promise.all([
      supabase.from("body_limits").select("areas").eq("client_id", clientId).maybeSingle(),
      supabase.from("soreness_logs").select("levels").eq("client_id", clientId).eq("log_date", isoDateInTz(new Date())).maybeSingle(),
      supabase.from("exercises").select("id, primary_muscle, secondary_muscles").in("id", exerciseIds),
    ]);
    const areas = (lim?.areas ?? []) as string[];
    const soreList = soreMuscles((sore?.levels ?? {}) as SorenessLevels);
    for (const x of muscles ?? []) {
      const hits = limitHits(areas, x.primary_muscle, x.secondary_muscles ?? []);
      const parts: string[] = [];
      if (hits.length) parts.push(t("compass.limits.warning", { areas: hits.map((a) => t(`compass.limits.areas.${a}` as MessageKey)).join(", ") }));
      if (soreList.includes(x.primary_muscle as never)) parts.push(t("compass.soreness.exerciseWarning", { muscle: t(`training.muscles.${x.primary_muscle}` as MessageKey) }));
      if (parts.length) warnings[x.id] = parts.join(" · ");
    }
  }

  // Geräte-Gedächtnis: gemerkte Einstellungen je Übung
  const machines: Record<string, { id: string; gym: string; settings: string }[]> = {};
  if (exerciseIds.length) {
    const { data: ms } = await supabase.from("machine_settings").select("id, exercise_id, gym, settings")
      .eq("client_id", clientId).in("exercise_id", exerciseIds).order("gym").limit(300);
    for (const m of ms ?? []) (machines[m.exercise_id] ??= []).push({ id: m.id, gym: m.gym, settings: m.settings });
  }

  return (
    <WorkoutTracker
      machines={machines}
      videos={videos}
      sessionId={sessionId.success ? sessionId.data : null}
      serverState={serverState}
      template={template}
      previous={previous}
      records={records}
      ghosts={ghosts}
      warnings={warnings}
      notice={[!lighter ? "" : byRecovery ? t(dropSets ? "recovery.training.activeNoticeSets" : "recovery.training.activeNotice", { pct: lighter }) : t("cycleSync.lighterActive", { pct: lighter }), ...notices].filter(Boolean).join(" ") || undefined}
    />
  );
}

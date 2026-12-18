/** M11: Unterschied zwischen zwei veröffentlichten Planversionen, je Woche und Trainingstag. */
export interface DiffExercise {
  exercise_id: string; name: string; sets: number; reps_min: number | null; reps_max: number | null;
  weight_kg: number | null; duration_seconds: number | null; rest_seconds: number | null;
}
export interface DiffDay { day_index: number; name: string; is_rest: boolean; exercises: DiffExercise[] }
export interface DiffWeek { label: string; days: DiffDay[] }

export interface ExerciseChange { name: string; from: DiffExercise; to: DiffExercise; fields: ("sets" | "reps" | "weight" | "duration" | "rest")[] }
export interface DayDiff {
  week: number; day_index: number; name: string;
  status: "added" | "removed" | "changed" | "restChanged";
  added: string[]; removed: string[]; changed: ExerciseChange[];
}
export interface PlanDiff { days: DayDiff[]; weeksBefore: number; weeksAfter: number; unchanged: boolean }

function fieldsChanged(a: DiffExercise, b: DiffExercise): ExerciseChange["fields"] {
  const f: ExerciseChange["fields"] = [];
  if (a.sets !== b.sets) f.push("sets");
  if (a.reps_min !== b.reps_min || a.reps_max !== b.reps_max) f.push("reps");
  if ((a.weight_kg ?? null) !== (b.weight_kg ?? null)) f.push("weight");
  if ((a.duration_seconds ?? null) !== (b.duration_seconds ?? null)) f.push("duration");
  if ((a.rest_seconds ?? null) !== (b.rest_seconds ?? null)) f.push("rest");
  return f;
}

/** Übungen über die Übungs-ID zuordnen; doppelte Übungen am selben Tag der Reihe nach. */
function diffExercises(before: DiffExercise[], after: DiffExercise[]) {
  const pool = new Map<string, DiffExercise[]>();
  for (const e of before) pool.set(e.exercise_id, [...(pool.get(e.exercise_id) ?? []), e]);
  const added: string[] = []; const changed: ExerciseChange[] = [];
  for (const e of after) {
    const list = pool.get(e.exercise_id);
    const old = list?.shift();
    if (!old) { added.push(e.name); continue; }
    const fields = fieldsChanged(old, e);
    if (fields.length) changed.push({ name: e.name, from: old, to: e, fields });
  }
  const removed = [...pool.values()].flat().map((e) => e.name);
  return { added, removed, changed };
}

export function diffPlans(before: DiffWeek[], after: DiffWeek[]): PlanDiff {
  const days: DayDiff[] = [];
  const weeks = Math.max(before.length, after.length);
  for (let w = 0; w < weeks; w++) {
    const bw = before[w]; const aw = after[w];
    const idx = new Set([...(bw?.days ?? []).map((d) => d.day_index), ...(aw?.days ?? []).map((d) => d.day_index)]);
    for (const di of [...idx].sort((x, y) => x - y)) {
      const b = bw?.days.find((d) => d.day_index === di);
      const a = aw?.days.find((d) => d.day_index === di);
      const bTrain = b && !b.is_rest ? b : null;
      const aTrain = a && !a.is_rest ? a : null;
      if (!bTrain && !aTrain) continue;
      if (!bTrain && aTrain) { days.push({ week: w, day_index: di, name: aTrain.name, status: b ? "restChanged" : "added", added: aTrain.exercises.map((e) => e.name), removed: [], changed: [] }); continue; }
      if (bTrain && !aTrain) { days.push({ week: w, day_index: di, name: bTrain.name, status: a ? "restChanged" : "removed", added: [], removed: bTrain.exercises.map((e) => e.name), changed: [] }); continue; }
      const d = diffExercises(bTrain!.exercises, aTrain!.exercises);
      if (d.added.length || d.removed.length || d.changed.length || bTrain!.name !== aTrain!.name) {
        days.push({ week: w, day_index: di, name: aTrain!.name, status: "changed", ...d });
      }
    }
  }
  return { days, weeksBefore: before.length, weeksAfter: after.length, unchanged: days.length === 0 && before.length === after.length };
}

/** Kurzform einer Vorgabe, z. B. „3 × 8–10 · 60 kg“. */
export function prescription(e: DiffExercise, locale: string): string {
  const reps = e.reps_min != null ? (e.reps_max != null && e.reps_max !== e.reps_min ? `${e.reps_min}–${e.reps_max}` : `${e.reps_min}`) : null;
  const parts = [reps ? `${e.sets} × ${reps}` : e.duration_seconds ? `${e.sets} × ${e.duration_seconds} s` : `${e.sets} ×`];
  if (e.weight_kg != null) parts.push(`${e.weight_kg.toLocaleString(locale)} kg`);
  return parts.join(" · ");
}

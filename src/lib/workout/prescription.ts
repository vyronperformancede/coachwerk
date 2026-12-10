import type { MessageKey } from "@/i18n/translate";

export interface Prescription {
  sets: number;
  reps_min: number | null;
  reps_max: number | null;
  weight_kg: number | null;
  duration_seconds: number | null;
  distance_m: number | null;
  rpe: number | null;
  rir: number | null;
  tempo: string;
  rest_seconds: number | null;
}

type T = (k: MessageKey, v?: Record<string, string | number>) => string;

/** Kurzbeschreibung der Vorgabe, z. B. "3 × 8–12 · 60 kg · RPE 8". */
export function prescription(e: Prescription, t: T) {
  const parts: string[] = [];
  const reps = e.reps_min != null && e.reps_max != null && e.reps_max !== e.reps_min ? `${e.reps_min}–${e.reps_max}` : (e.reps_min ?? e.reps_max)?.toString();
  parts.push(reps ? `${e.sets} × ${reps}` : `${e.sets} ${t("training.editor.sets")}`);
  if (e.weight_kg != null) parts.push(`${e.weight_kg} kg`);
  if (e.duration_seconds != null) parts.push(`${e.duration_seconds} s`);
  if (e.distance_m != null) parts.push(`${e.distance_m} m`);
  if (e.rpe != null) parts.push(`RPE ${e.rpe}`);
  if (e.rir != null) parts.push(`RIR ${e.rir}`);
  if (e.tempo) parts.push(`${t("training.editor.tempo")} ${e.tempo}`);
  if (e.rest_seconds != null) parts.push(`${t("training.editor.rest")} ${e.rest_seconds}`);
  return parts.join(" · ");
}


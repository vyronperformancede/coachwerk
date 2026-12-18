import { limitHits, type LimitArea } from "@/lib/compass/training";

/** M17 Plan-Warnungen: Übungen gegen Beschwerden des Kunden und verfügbare Ausstattung prüfen. Hinweise, keine Diagnose. */
export interface PlanExercise { id: string; name: string; primary: string | null; secondary: string[]; equipment: string | null }

/** Geräte, die meist nur im Studio stehen. */
export const GYM_EQUIPMENT = ["barbell", "cable", "machine", "smith_machine"] as const;

export function planWarnings(exercises: PlanExercise[], limits: readonly string[], facilities: readonly string[]) {
  const seen = new Set<string>();
  const unique = exercises.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
  const limit = unique
    .map((e) => ({ id: e.id, name: e.name, areas: limitHits(limits, e.primary, e.secondary) as LimitArea[] }))
    .filter((w) => w.areas.length > 0);
  const noGym = facilities.length > 0 && !facilities.some((f) => f === "gym" || f === "studio");
  const equipment = noGym
    ? unique.filter((e) => e.equipment && (GYM_EQUIPMENT as readonly string[]).includes(e.equipment)).map((e) => ({ id: e.id, name: e.name, equipment: e.equipment! }))
    : [];
  return { limit, equipment, count: limit.length + equipment.length };
}

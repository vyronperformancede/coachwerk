import { z } from "zod";

/** Leistungstests (§16): reine Messwerte und Vergleiche – keine Diagnosen oder Bewertungen der Gesundheit. */
export const TEST_CATEGORIES = ["strength", "endurance", "flexibility", "mobility", "coordination", "custom"] as const;
export type TestCategory = (typeof TEST_CATEGORIES)[number];

export interface AssessmentTest {
  key: string; label: string; category: TestCategory; unit: string; higher_is_better: boolean; instructions?: string;
}

/** Vorlagen-Tests; Bezeichnungen und Anleitungen kommen aus den Übersetzungen (assessments.presets.<key>). */
export const PRESET_TESTS: { key: string; category: TestCategory; unit: string; higher_is_better: boolean }[] = [
  { key: "pushups", category: "strength", unit: "reps", higher_is_better: true },
  { key: "squats_60s", category: "strength", unit: "reps", higher_is_better: true },
  { key: "plank", category: "strength", unit: "s", higher_is_better: true },
  { key: "grip", category: "strength", unit: "kg", higher_is_better: true },
  { key: "cooper", category: "endurance", unit: "m", higher_is_better: true },
  { key: "row_500", category: "endurance", unit: "s", higher_is_better: false },
  { key: "step_recovery", category: "endurance", unit: "bpm", higher_is_better: false },
  { key: "sit_reach", category: "flexibility", unit: "cm", higher_is_better: true },
  { key: "shoulder_reach", category: "flexibility", unit: "cm", higher_is_better: false },
  { key: "deep_squat", category: "mobility", unit: "score", higher_is_better: true },
  { key: "knee_to_wall", category: "mobility", unit: "cm", higher_is_better: true },
  { key: "single_leg_stand", category: "coordination", unit: "s", higher_is_better: true },
  { key: "jump_rope", category: "coordination", unit: "reps", higher_is_better: true },
];
export const UNITS = ["reps", "s", "kg", "m", "cm", "bpm", "score", "min", "%"] as const;

export const testSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,40}$/),
  label: z.string().trim().min(1).max(120),
  category: z.enum(TEST_CATEGORIES),
  unit: z.string().trim().min(1).max(20),
  higher_is_better: z.boolean(),
  instructions: z.string().trim().max(1000).optional(),
});
export const testsSchema = z.array(testSchema).min(1).max(40).refine((ts) => new Set(ts.map((x) => x.key)).size === ts.length);

/** Schlüssel für eigene Tests aus dem Namen (eindeutig innerhalb der Vorlage). */
export function customKey(label: string, taken: Set<string>): string {
  const base = "c_" + (label.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "test");
  let key = base, i = 2;
  while (taken.has(key)) key = `${base}_${i++}`.slice(0, 40);
  taken.add(key);
  return key;
}

export type Trend = "better" | "worse" | "same" | null;
/** Vergleich zweier Messwerte entsprechend der Testrichtung. */
export function trend(prev: number | null | undefined, cur: number | null | undefined, higherIsBetter: boolean): Trend {
  if (prev == null || cur == null) return null;
  if (cur === prev) return "same";
  return (cur > prev) === higherIsBetter ? "better" : "worse";
}

/** Matrix Test × Termin (chronologisch) mit Veränderung zum vorherigen und ersten Wert. */
export function comparison(tests: AssessmentTest[], sessions: { id: string; date: string; results: Record<string, number | null> }[]) {
  const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  return tests.map((test) => {
    const values = ordered.map((s) => s.results[test.key] ?? null);
    const present = values.filter((v): v is number => v != null);
    const first = present[0] ?? null, last = present.at(-1) ?? null;
    return {
      test,
      values: values.map((v, i) => {
        const prev = values.slice(0, i).reverse().find((x) => x != null) ?? null;
        return { value: v, delta: v != null && prev != null ? Math.round((v - prev) * 1000) / 1000 : null, trend: trend(prev, v, test.higher_is_better) };
      }),
      total: present.length >= 2 ? { delta: Math.round((last! - first!) * 1000) / 1000, trend: trend(first, last, test.higher_is_better) } : null,
    };
  });
}

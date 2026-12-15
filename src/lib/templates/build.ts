/**
 * Wandelt Vorlagen der Bibliothek in die Strukturen der Plan-Editoren um (reine Funktionen, ohne Datenbank).
 */
import type { Locale } from "@/i18n/config";
import type { NutritionTemplate, TrainingTemplate } from "@/content/templates/types";
import type { ProgramStructure } from "@/lib/validation/training";

export function trainingSlugs(tpl: TrainingTemplate): string[] {
  return [...new Set(tpl.weeks.flatMap((w) => w.days.flatMap((d) => d.exercises.map((e) => e.slug))))];
}

export function nutritionCodes(tpl: NutritionTemplate): string[] {
  return [...new Set(tpl.days.flatMap((d) => d.meals.flatMap((m) => m.items.map((x) => x.code))))];
}

/** Struktur für save_program_structure. Fehlt eine Übung in der Zuordnung, wird ein Fehler geworfen. */
export function toProgramStructure(tpl: TrainingTemplate, exerciseIds: Map<string, string>, locale: Locale): ProgramStructure {
  const id = (slug: string) => {
    const v = exerciseIds.get(slug);
    if (!v) throw new Error(`template_exercise_missing:${slug}`);
    return v;
  };
  return tpl.weeks.map((w) => ({
    label: w.label?.[locale] ?? null,
    phase: w.phase?.[locale] ?? null,
    is_deload: Boolean(w.deload),
    days: w.days.map((d) => ({
      day_index: d.day,
      name: d.name[locale],
      is_rest: false,
      notes: d.notes?.[locale] ?? null,
      circuits: d.circuits ?? [],
      exercises: d.exercises.map((e) => ({
        exercise_id: id(e.slug),
        group_key: e.group ?? null,
        set_type: "work" as const,
        warmup_sets: e.warmup ?? 0,
        sets: e.sets,
        reps_min: e.reps?.[0] ?? null,
        reps_max: e.reps?.[1] ?? null,
        weight_kg: null,
        rest_seconds: e.rest ?? null,
        tempo: null,
        rpe: e.rpe ?? null,
        rir: e.rir ?? null,
        duration_seconds: e.seconds ?? null,
        distance_m: null,
        notes: e.note?.[locale] ?? null,
      })),
    })),
  }));
}

/** Struktur für save_nutrition_structure (Lebensmittel bereits in die Organisation übernommen). */
export function toNutritionStructure(tpl: NutritionTemplate, foodIds: Map<string, string>, locale: Locale) {
  const id = (code: string) => {
    const v = foodIds.get(code);
    if (!v) throw new Error(`template_food_missing:${code}`);
    return v;
  };
  return tpl.days.map((d) => ({
    name: d.name[locale],
    kind: d.kind,
    weekdays: d.weekdays,
    kcal_target: d.targets.kcal,
    protein_target_g: d.targets.protein,
    carbs_target_g: d.targets.carbs,
    fat_target_g: d.targets.fat,
    fiber_target_g: d.targets.fiber,
    water_target_ml: d.targets.water,
    kcal_tolerance_pct: 5,
    macro_tolerance_pct: 10,
    notes: d.notes?.[locale] ?? null,
    meals: d.meals.map((m) => ({
      slot: m.slot,
      name: m.name[locale],
      time_hint: m.time,
      notes: m.notes?.[locale] ?? null,
      items: m.items.map((x) => ({ food_id: id(x.code), amount: x.amount, alternative_group: null, notes: null })),
    })),
  }));
}

export interface Per100 { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null }
export interface Totals { kcal: number; protein: number; carbs: number; fat: number; fiber: number }

/** Summe einer Lebensmittelliste aus Werten je 100 g/ml (unbekannte Werte zählen als 0). */
export function sumItems(items: { code: string; amount: number }[], per100: Map<string, Per100>): Totals {
  const t: Totals = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const it of items) {
    const f = per100.get(it.code);
    if (!f) continue;
    const k = it.amount / 100;
    t.kcal += (f.kcal ?? 0) * k;
    t.protein += (f.protein_g ?? 0) * k;
    t.carbs += (f.carbs_g ?? 0) * k;
    t.fat += (f.fat_g ?? 0) * k;
    t.fiber += (f.fiber_g ?? 0) * k;
  }
  return t;
}

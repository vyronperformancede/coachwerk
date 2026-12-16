import { describe, expect, it } from "vitest";
import {
  ageFrom, normalizePlanOutput, planDraftSchema, planOptionsSchema, planOutputSchema, planSystemPrompt, planUserText, scaleDayToTarget, sumDay,
  toNutritionStructureFromDraft, toProgramStructureFromDraft, type PlanAiOutput, type PlanClientData,
} from "./plan-prompt";
import { programStructureSchema } from "@/lib/validation/training";
import { nutritionStructureSchema } from "@/lib/validation/nutrition";

const exercises = new Map([
  ["squat", { measure: "reps_weight" }],
  ["plank", { measure: "time" }],
  ["push-up", { measure: "reps" }],
]);
const foods = new Map([
  ["OATS", { kcal: 350, protein_g: 13, carbs_g: 55, fat_g: 7, fiber_g: 10 }],
  ["SKYR", { kcal: 65, protein_g: 11, carbs_g: 4, fat_g: 0.2, fiber_g: 0 }],
]);

const client: PlanClientData = {
  goals: "Muskelaufbau, Anna will fitter werden", experience: "beginner", trainingDays: 3, availableTimes: "abends", facilities: ["gym"],
  equipment: null, nutritionPreferences: "vegetarisch", restrictions: "Knie links nach Meniskus-OP", restrictionsWithheld: false, age: 31, weightKg: 64.5, heightCm: 168,
};

function output(over: Partial<PlanAiOutput> = {}): PlanAiOutput {
  return {
    summary: "Ganzkörper 3×/Woche.", considerations: ["Knie beobachten"], medical_flag: true,
    training: {
      name: "Ganzkörper", goal: "Muskelaufbau", description: "",
      progression: [
        { label: "Woche 1", sets_delta: 0, rir_delta: 0, is_deload: false },
        { label: "Woche 2", sets_delta: 1, rir_delta: -1, is_deload: false },
        { label: "Woche 3", sets_delta: -1, rir_delta: 2, is_deload: true },
      ],
      days: [
        { day_index: 0, name: "A", notes: "", exercises: [
          { slug: "squat", sets: 3, reps_min: 8, reps_max: 12, seconds: 0, rest_seconds: 120, rir: 2, notes: "bis 90 Grad" },
          { slug: "plank", sets: 2, reps_min: 10, reps_max: 0, seconds: 45, rest_seconds: 60, rir: -1, notes: "" },
          { slug: "unknown-move", sets: 3, reps_min: 8, reps_max: 10, seconds: 0, rest_seconds: 90, rir: 2, notes: "" },
        ] },
        { day_index: 0, name: "Doppelt", notes: "", exercises: [{ slug: "squat", sets: 3, reps_min: 5, reps_max: 5, seconds: 0, rest_seconds: 0, rir: 1, notes: "" }] },
        { day_index: 3, name: "B", notes: "", exercises: [{ slug: "push-up", sets: 12, reps_min: 0, reps_max: 0, seconds: 0, rest_seconds: 0, rir: 9, notes: "" }] },
      ],
    },
    nutrition: {
      name: "Vegetarisch 2.000", description: "",
      days: [
        { kind: "custom", name: "Jeder Tag", weekdays: [0, 1, 2, 3, 4], kcal: 2000, protein_g: 120, carbs_g: 220, fat_g: 60, fiber_g: 30, water_ml: 2500, notes: "",
          meals: [{ slot: "breakfast", name: "Frühstück", time: "07:30", items: [{ code: "OATS", amount: 300 }, { code: "SKYR", amount: 500 }, { code: "NOPE", amount: 50 }] }] },
      ],
    },
    ...over,
  };
}

describe("planOptionsSchema", () => {
  it("wandelt Formularwerte um", () => {
    const o = planOptionsSchema.parse({ mode: "both", weeks: "4", daysPerWeek: "3", minutes: "60", kcal: "", note: "  " });
    expect(o).toEqual({ mode: "both", weeks: 4, daysPerWeek: 3, minutes: 60, kcal: null, note: null });
    expect(planOptionsSchema.safeParse({ mode: "both", weeks: 9, daysPerWeek: 3, minutes: 60, kcal: "", note: "" }).success).toBe(false);
  });
});

describe("Prompt", () => {
  it("System-Prompt ist stabil sortiert und enthält Kataloge", () => {
    const ex = [{ slug: "b", name_de: "B", name_en: null, primary_muscle: "legs", equipment: "barbell", difficulty: 2, measure: "reps_weight" },
      { slug: "a", name_de: "A", name_en: "A en", primary_muscle: "chest", equipment: "bodyweight", difficulty: 1, measure: "reps" }];
    const fd = [{ code: "X1", name_de: "Hafer", name_en: "Oats", name_tr: null, unit: "g", kcal: 350, protein_g: 13, carbs_g: 55, fat_g: 7, fiber_g: 10 }];
    const p1 = planSystemPrompt("en", ex, fd);
    expect(p1).toBe(planSystemPrompt("en", [...ex].reverse(), fd));
    expect(p1.indexOf("a | A / A en")).toBeLessThan(p1.indexOf("b | B"));
    expect(p1).toContain("X1 | Hafer / Oats | g | 350 kcal");
    expect(p1).toContain("English");
  });
  it("Anfragetext enthält Anamnese, aber keine zurückgehaltenen Einschränkungen", () => {
    const opts = planOptionsSchema.parse({ mode: "both", weeks: 4, daysPerWeek: 3, minutes: 60, kcal: 2000, note: "Fokus Beine" });
    const txt = planUserText(opts, client);
    expect(txt).toContain("3 Trainingstage pro Woche");
    expect(txt).toContain("Kalorienvorgabe des Coaches: 2000 kcal");
    expect(txt).toContain("Meniskus");
    expect(txt).toContain("Alter 31, Gewicht 64.5 kg, Größe 168 cm");
    const withheld = planUserText(opts, { ...client, restrictions: null, restrictionsWithheld: true });
    expect(withheld).not.toContain("Meniskus");
    expect(withheld).toContain("nicht übermittelt");
  });
  it("Ausgabeschema enthält nur die gewünschten Teile", () => {
    expect(Object.keys(planOutputSchema("training").properties)).toEqual(["summary", "considerations", "medical_flag", "training"]);
    expect(planOutputSchema("both").required).toEqual(["summary", "considerations", "medical_flag", "training", "nutrition"]);
  });
});

describe("normalizePlanOutput", () => {
  const opts = { mode: "both" as const, weeks: 4, daysPerWeek: 3 };
  const { draft, dropped } = normalizePlanOutput(output(), opts, exercises, foods);

  it("entfernt unbekannte Übungen/Lebensmittel und doppelte Tage", () => {
    expect(dropped).toEqual({ exercises: 1, foods: 1 });
    const days = draft.training!.weeks[0].days;
    expect(days.map((d) => d.day_index)).toEqual([0, 3]);
    expect(days[0].exercises.map((e) => e.slug)).toEqual(["squat", "plank"]);
  });
  it("setzt Messart-gerechte Werte und begrenzt Zahlen", () => {
    const [squat, plank] = draft.training!.weeks[0].days[0].exercises;
    expect(squat).toMatchObject({ sets: 3, reps_min: 8, reps_max: 12, seconds: null, rir: 2, rest_seconds: 120 });
    expect(plank).toMatchObject({ reps_min: null, reps_max: null, seconds: 45, rir: null });
    const push = draft.training!.weeks[0].days[1].exercises[0];
    expect(push).toMatchObject({ sets: 8, reps_min: 8, reps_max: 12, rir: 5, rest_seconds: null });
  });
  it("erzeugt Wochen aus der Progression (fehlende Wochen wie Woche 1)", () => {
    const w = draft.training!.weeks;
    expect(w).toHaveLength(4);
    expect(w[1].days[0].exercises[0]).toMatchObject({ sets: 4, rir: 1 });
    expect(w[2]).toMatchObject({ is_deload: true });
    expect(w[2].days[0].exercises[0]).toMatchObject({ sets: 2, rir: 4 });
    expect(w[3].days[0].exercises[0]).toMatchObject({ sets: 3, rir: 2 });
  });
  it("skaliert Mengen auf das Kalorienziel und ergänzt fehlende Wochentage", () => {
    const day = draft.nutrition!.days[0];
    expect(day.weekdays).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const kcal = sumDay(day, foods).kcal;
    expect(Math.abs(kcal - 2000) / 2000).toBeLessThan(0.05);
    expect(day.meals[0].items.every((i) => i.amount % 5 === 0)).toBe(true);
  });
  it("ergibt einen gültigen Entwurf und gültige Editor-Strukturen", () => {
    expect(planDraftSchema.safeParse(draft).success).toBe(true);
    const ids = new Map([["squat", "00000000-0000-4000-8000-000000000001"], ["plank", "00000000-0000-4000-8000-000000000002"], ["push-up", "00000000-0000-4000-8000-000000000003"]]);
    expect(programStructureSchema.safeParse(toProgramStructureFromDraft(draft.training!, ids)).success).toBe(true);
    const foodIds = new Map([["OATS", "00000000-0000-4000-8000-000000000011"], ["SKYR", "00000000-0000-4000-8000-000000000012"]]);
    expect(nutritionStructureSchema.safeParse(toNutritionStructureFromDraft(draft.nutrition!, foodIds)).success).toBe(true);
  });
  it("lässt nicht angeforderte Teile weg", () => {
    const only = normalizePlanOutput(output(), { ...opts, mode: "training" }, exercises, foods).draft;
    expect(only.nutrition).toBeNull();
    expect(only.training).not.toBeNull();
  });
});

describe("Hilfsfunktionen", () => {
  it("skaliert nicht bei kleiner Abweichung", () => {
    const day = { kcal: 350, meals: [{ slot: "breakfast" as const, name: "x", time: null, items: [{ code: "OATS", amount: 100 }] }] };
    expect(scaleDayToTarget(day, foods)).toBe(day);
  });
  it("berechnet das Alter", () => {
    expect(ageFrom("1990-12-17", "2026-12-16")).toBe(35);
    expect(ageFrom("1990-12-16", "2026-12-16")).toBe(36);
    expect(ageFrom(null, "2026-12-16")).toBeNull();
  });
});

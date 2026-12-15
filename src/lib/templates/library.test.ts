import { circuitPresets, circuitTemplates } from "@/content/templates/circuits";
import { circuitListSchema } from "@/lib/workout/circuit";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { libraryTemplates, nutritionTemplates, trainingTemplates, findTemplate } from "@/content/templates";
import { programStructureSchema } from "@/lib/validation/training";
import { nutritionStructureSchema } from "@/lib/validation/nutrition";
import { nutritionCodes, sumItems, toNutritionStructure, toProgramStructure, trainingSlugs, type Per100 } from "./build";

const migration = (name: string) => readFileSync(path.resolve(__dirname, "../../../supabase/migrations", name), "utf8");

/** Übungen der globalen Bibliothek: Slug → Messart. */
const exercises = new Map<string, string>();
for (const m of migration("20261210000510_exercise_library.sql").matchAll(/^\('([a-z0-9-]+)',.*?::public\.muscle_group\[\],'[a-z_]+',[0-9],'([a-z_]+)'/gm)) {
  exercises.set(m[1], m[2]);
}

/** Grunddatenbank: BLS-Code → Nährwerte je 100 g/ml. */
const foods = new Map<string, Per100>();
const num = (s: string) => (s === "null" ? null : Number(s));
for (const m of migration("20261212003100_base_foods_bls_data.sql").matchAll(
  /^\('([A-Z0-9]+)','[^']*','[^']*','[^']*',(?:'[^']*'|null),'[^']*','(?:g|ml)',([0-9.]+|null),([0-9.]+|null),([0-9.]+|null),([0-9.]+|null),([0-9.]+|null)/gm,
)) {
  foods.set(m[1], { kcal: num(m[2]), protein_g: num(m[3]), carbs_g: num(m[4]), fat_g: num(m[5]), fiber_g: num(m[6]) });
}

/** Alle Texte (Objekte mit de/en/tr) einer Vorlage. */
function texts(obj: unknown, out: Record<string, string>[] = []): Record<string, string>[] {
  if (obj && typeof obj === "object") {
    const o = obj as Record<string, unknown>;
    if (typeof o.de === "string" && "en" in o) out.push(o as Record<string, string>);
    else Object.values(o).forEach((v) => texts(v, out));
  }
  return out;
}

describe("Vorlagen-Bibliothek", () => {
  it("liest die Bibliotheken aus den Migrationen", () => {
    expect(exercises.size).toBeGreaterThan(200);
    expect(foods.size).toBeGreaterThan(5000);
  });

  it("hat eindeutige Slugs und findet Vorlagen", () => {
    const slugs = libraryTemplates.map((x) => x.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/);
    expect(findTemplate(slugs[0])?.slug).toBe(slugs[0]);
    expect(findTemplate("gibt-es-nicht")).toBeUndefined();
    expect(trainingTemplates.length).toBeGreaterThanOrEqual(6);
    expect(nutritionTemplates.length).toBeGreaterThanOrEqual(4);
  });

  it("hat alle Texte in Deutsch, Englisch und Türkisch", () => {
    for (const tpl of libraryTemplates) {
      for (const x of texts(tpl)) {
        for (const l of ["de", "en", "tr"]) expect(x[l]?.trim(), `${tpl.slug}: ${x.de}`).toBeTruthy();
        if (x.de.length > 15) expect(x.tr, `${tpl.slug}: tr wie de`).not.toBe(x.de);
      }
    }
  });

  it("nutzt nur vorhandene Übungen mit passender Vorgabe (Wiederholungen bzw. Zeit)", () => {
    for (const tpl of trainingTemplates) {
      for (const slug of trainingSlugs(tpl)) expect(exercises.has(slug), `${tpl.slug}: ${slug}`).toBe(true);
      for (const d of tpl.weeks.flatMap((w) => w.days)) for (const e of d.exercises) {
        const measure = exercises.get(e.slug);
        // Im Zirkel darf auch eine Wiederholungs-Übung nach Zeit laufen (z. B. 40 s Kniebeugen)
        const timedInCircuit = e.seconds != null && d.circuits?.some((c) => c.key === e.group);
        if ((measure === "reps" || measure === "reps_weight") && !timedInCircuit) expect(e.reps, `${tpl.slug}: ${e.slug}`).toBeDefined();
        else expect(e.seconds, `${tpl.slug}: ${e.slug}`).toBeDefined();
      }
    }
  });

  it("Zirkel-Vorlagen: jeder Zirkel hat Übungen, jede Gruppe einen Zirkel", () => {
    for (const tpl of circuitTemplates) {
      for (const d of tpl.weeks.flatMap((w) => w.days)) {
        expect(d.circuits?.length, `${tpl.slug}: ${d.name.de}`).toBeTruthy();
        expect(circuitListSchema.safeParse(d.circuits).success).toBe(true);
        for (const c of d.circuits ?? []) expect(d.exercises.filter((e) => e.group === c.key).length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(circuitPresets.length).toBeGreaterThanOrEqual(4);
    expect(new Set(circuitPresets.map((p) => p.id)).size).toBe(circuitPresets.length);
  });

  it("erzeugt gültige Trainingsplan-Strukturen", () => {
    for (const tpl of trainingTemplates) {
      const ids = new Map(trainingSlugs(tpl).map((s) => [s, crypto.randomUUID()]));
      for (const l of ["de", "en", "tr"] as const) {
        const parsed = programStructureSchema.safeParse(toProgramStructure(tpl, ids, l));
        expect(parsed.success, `${tpl.slug} (${l})`).toBe(true);
      }
      const days = new Set(tpl.weeks[0].days.map((d) => d.day));
      expect(days.size, tpl.slug).toBe(tpl.daysPerWeek);
    }
    expect(() => toProgramStructure(trainingTemplates[0], new Map(), "de")).toThrow(/template_exercise_missing/);
  });

  it("erzeugt gültige Ernährungsplan-Strukturen mit Lebensmitteln aus der Grunddatenbank", () => {
    for (const tpl of nutritionTemplates) {
      for (const code of nutritionCodes(tpl)) expect(foods.has(code), `${tpl.slug}: ${code}`).toBe(true);
      const ids = new Map(nutritionCodes(tpl).map((c) => [c, crypto.randomUUID()]));
      for (const l of ["de", "en", "tr"] as const) {
        expect(nutritionStructureSchema.safeParse(toNutritionStructure(tpl, ids, l)).success, `${tpl.slug} (${l})`).toBe(true);
      }
    }
  });

  it("Zielwerte passen zu den Mahlzeiten (kcal ±5 %, Makros ±10 %)", () => {
    for (const tpl of nutritionTemplates) {
      expect(tpl.kcal).toBe(tpl.days[0].targets.kcal);
      for (const d of tpl.days) {
        const sum = sumItems(d.meals.flatMap((m) => m.items), foods);
        const near = (actual: number, target: number, pct: number, what: string) =>
          expect(Math.abs(actual - target) / target, `${tpl.slug}/${d.name.de} ${what}: ${actual.toFixed(0)} statt ${target}`).toBeLessThanOrEqual(pct);
        near(sum.kcal, d.targets.kcal, 0.05, "kcal");
        near(sum.protein, d.targets.protein, 0.1, "Eiweiß");
        near(sum.carbs, d.targets.carbs, 0.1, "Kohlenhydrate");
        near(sum.fat, d.targets.fat, 0.1, "Fett");
        expect(sum.fiber, `${tpl.slug} Ballaststoffe`).toBeGreaterThanOrEqual(d.targets.fiber * 0.9);
      }
    }
  });
});

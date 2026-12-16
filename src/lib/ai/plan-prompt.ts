import { z } from "zod";
import { DAY_KINDS, MEAL_SLOTS } from "@/lib/validation/nutrition";

/**
 * KI-Planentwurf aus der Anamnese (rein lokal, ohne Anbieterbindung, testbar).
 * Das Modell wählt Übungen nur aus der globalen Übungsbibliothek (per Slug) und Lebensmittel nur aus der kuratierten
 * Grunddatenbank (per BLS-Code). Nährwerte rechnet immer die App, nie das Modell. Der Coach prüft den Entwurf und übernimmt
 * ihn als unveröffentlichten Entwurf in die normalen Plan-Editoren.
 */

export const PLAN_MODES = ["both", "training", "nutrition"] as const;
export type PlanMode = (typeof PLAN_MODES)[number];
export const PLAN_LOCALES = ["de", "en", "tr"] as const;
type Locale = (typeof PLAN_LOCALES)[number];
const LANG: Record<Locale, string> = { de: "Deutsch", en: "English", tr: "Türkçe" };

export const FACILITIES = ["gym", "home", "outdoor", "studio", "other"] as const;
export const EXPERIENCES = ["none", "beginner", "intermediate", "advanced", "competitive"] as const;

/** Optionen, die der Coach vor dem Erstellen wählt. */
export const planOptionsSchema = z.object({
  mode: z.enum(PLAN_MODES),
  weeks: z.coerce.number().int().min(1).max(8),
  daysPerWeek: z.coerce.number().int().min(1).max(7),
  minutes: z.coerce.number().int().min(20).max(150),
  kcal: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1000).max(6000).nullable()),
  note: z.string().trim().max(600).transform((s) => s || null),
});
export type PlanOptions = z.infer<typeof planOptionsSchema>;

export interface PlanClientData {
  goals: string | null;
  experience: (typeof EXPERIENCES)[number] | null;
  trainingDays: number | null;
  availableTimes: string | null;
  facilities: string[];
  equipment: string | null;
  nutritionPreferences: string | null;
  /** Gesundheitliche Einschränkungen (nur mit Einwilligung zur Anamnese erfasst). */
  restrictions: string | null;
  /** true, wenn Einschränkungen vorliegen, aber wegen Medikamenten-/Substanzbezug nicht übertragen werden. */
  restrictionsWithheld: boolean;
  age: number | null;
  weightKg: number | null;
  heightCm: number | null;
}

export interface CatalogExercise { slug: string; name_de: string; name_en: string | null; primary_muscle: string; equipment: string; difficulty: number; measure: string }
export interface CatalogFood { code: string; name_de: string; name_en: string | null; name_tr: string | null; unit: string; kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null }

const MAX_TEXT = 1200;
function clip(s: string | null | undefined, n = MAX_TEXT) {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)} …` : t;
}
const num = (v: number | null | undefined) => (v == null ? "?" : String(Math.round(v * 10) / 10));

/**
 * Systemanweisung inkl. Katalogen. Bewusst stabil (Prompt-Caching): hängt nur von Sprache und Katalog ab.
 * Kataloge werden sortiert, damit dieselbe Datenbank denselben Text ergibt.
 */
export function planSystemPrompt(locale: Locale, exercises: CatalogExercise[], foods: CatalogFood[]) {
  const ex = [...exercises].sort((a, b) => a.slug.localeCompare(b.slug))
    .map((e) => `${e.slug} | ${e.name_de}${e.name_en ? ` / ${e.name_en}` : ""} | ${e.primary_muscle} | ${e.equipment} | L${e.difficulty} | ${e.measure}`);
  const fd = [...foods].sort((a, b) => a.code.localeCompare(b.code))
    .map((f) => `${f.code} | ${f.name_de}${f.name_en ? ` / ${f.name_en}` : ""} | ${f.unit} | ${num(f.kcal)} kcal, E ${num(f.protein_g)}, K ${num(f.carbs_g)}, F ${num(f.fat_g)}`);
  return [
    "Du entwirfst für einen Fitness- und Ernährungscoach einen ersten Trainings- und/oder Ernährungsplan für eine Kundin bzw. einen Kunden.",
    "Grundlage sind die Angaben aus dem Anamnesebogen und die Vorgaben des Coaches. Der Coach prüft, ändert und gibt den Plan selbst frei.",
    "Regeln:",
    "- Keine Diagnosen, keine Therapie, keine Medikamente, keine Supplement-Dosierungen, keine Substanzen. Bei Verletzungen, Schmerzen oder Erkrankungen: belastende Übungen meiden oder durch schonende Alternativen ersetzen, in considerations nennen, was der Coach prüfen oder ärztlich abklären lassen sollte, und medical_flag auf true setzen.",
    "- Übungen NUR aus der Übungsliste unten, angegeben per Slug (exakt wie in der Liste). Nur Übungen, die mit der genannten Trainingsumgebung und Ausstattung machbar sind.",
    "- Messart der Übung beachten: reps_weight/reps → reps_min und reps_max setzen, seconds 0; time → seconds setzen, reps 0; distance/time_distance → seconds setzen (Dauer), reps 0.",
    "- rir = Wiederholungen in Reserve (0–5), -1 = keine Angabe. rest_seconds = Satzpause. sets 1–8.",
    "- Trainingstage: day_index 0 = Montag … 6 = Sonntag, genau so viele Tage wie vorgegeben, mit sinnvollen Ruhetagen dazwischen. Dauer je Einheit grob einhalten (inkl. Pausen).",
    "- progression: genau ein Eintrag je Woche (Woche 1 zuerst, Woche 1 mit 0/0). sets_delta und rir_delta verändern alle Übungen der Woche gegenüber Woche 1 (z. B. Woche 3: sets_delta 1, rir_delta -1). Entlastungswoche: is_deload true und sets_delta negativ.",
    "- Lebensmittel NUR aus der Lebensmittelliste unten, angegeben per Code, Menge in g bzw. ml (Einheit der Liste). Nährwerte stehen je 100 g/ml.",
    "- Tagestypen: bei Training meist ein Trainingstag (kind training, weekdays = Trainingstage) und ein Ruhetag (kind rest, übrige Tage); sonst ein Tagestyp custom für alle 7 Tage. weekdays aller Tagestypen zusammen genau einmal 0–6.",
    "- Zielwerte (kcal, Eiweiß, Kohlenhydrate, Fett, Ballaststoffe, Wasser) realistisch aus Ziel, Gewicht, Größe, Alter und Aktivität ableiten; eine Kalorienvorgabe des Coaches hat Vorrang. Mahlzeiten-Mengen so wählen, dass die Summe ungefähr zu den Zielwerten passt; die App skaliert die Mengen anschließend genau.",
    "- Ernährungsvorlieben und Unverträglichkeiten strikt beachten (z. B. vegetarisch, laktosefrei). 3–6 Mahlzeiten, je 2–6 Lebensmittel, alltagstaugliche Kombinationen.",
    "- Erfinde keine Angaben über die Person. Fehlt etwas (z. B. Gewicht), triff eine vorsichtige Annahme und nenne sie in considerations.",
    "- Keine Namen, keine Platzhalter wie [PERSON_1] in den Texten. Planname kurz und sachlich (z. B. „Ganzkörper 3×/Woche – Muskelaufbau“).",
    "- summary: 2–4 Sätze, warum der Plan so aufgebaut ist. considerations: höchstens 6 kurze Punkte, die der Coach prüfen sollte.",
    `- Schreibe alle Texte auf ${LANG[locale]}.`,
    "",
    "Übungsliste (slug | Name | Hauptmuskel | Ausstattung | Schwierigkeit | Messart):",
    ...ex,
    "",
    "Lebensmittelliste (code | Name | Einheit | je 100 g/ml):",
    ...fd,
  ].join("\n");
}

/** Anfragetext (wird vor der Übertragung zusätzlich pseudonymisiert). */
export function planUserText(opts: PlanOptions, c: PlanClientData) {
  const lines: string[] = [];
  lines.push(`Gewünscht: ${opts.mode === "both" ? "Trainingsplan und Ernährungsplan" : opts.mode === "training" ? "nur Trainingsplan" : "nur Ernährungsplan"}`);
  if (opts.mode !== "nutrition") lines.push(`Trainingsplan: ${opts.daysPerWeek} Trainingstage pro Woche, ca. ${opts.minutes} Minuten je Einheit, ${opts.weeks} Woche(n)`);
  if (opts.mode === "nutrition") lines.push(`Trainingstage pro Woche (für Tagestypen): ${opts.daysPerWeek}`);
  if (opts.mode !== "training" && opts.kcal) lines.push(`Kalorienvorgabe des Coaches: ${opts.kcal} kcal (an Trainingstagen, Ruhetage etwas weniger möglich)`);
  if (opts.note) lines.push(`Hinweis des Coaches: ${clip(opts.note, 600)}`);
  lines.push("", "Anamnese:");
  lines.push(`- Ziele: ${clip(c.goals, 1500) || "–"}`);
  lines.push(`- Trainingserfahrung: ${c.experience ?? "–"}`);
  if (c.trainingDays != null) lines.push(`- Gewünschte Trainingstage pro Woche: ${c.trainingDays}`);
  if (c.availableTimes) lines.push(`- Verfügbare Zeiten: ${clip(c.availableTimes, 300)}`);
  lines.push(`- Trainingsumgebung: ${c.facilities.length ? c.facilities.join(", ") : "–"}`);
  if (c.equipment) lines.push(`- Ausstattung: ${clip(c.equipment, 600)}`);
  if (c.nutritionPreferences) lines.push(`- Ernährungsvorlieben/Unverträglichkeiten: ${clip(c.nutritionPreferences, 600)}`);
  if (c.restrictions) lines.push(`- Gesundheitliche Einschränkungen/Verletzungen: ${clip(c.restrictions, 1200)}`);
  else if (c.restrictionsWithheld) lines.push("- Gesundheitliche Einschränkungen: vorhanden, aber nicht übermittelt. Plan vorsichtig gestalten und in considerations darauf hinweisen, dass der Coach sie selbst berücksichtigen muss.");
  const body = [c.age != null ? `Alter ${c.age}` : null, c.weightKg != null ? `Gewicht ${num(c.weightKg)} kg` : null, c.heightCm != null ? `Größe ${num(c.heightCm)} cm` : null].filter(Boolean);
  if (body.length) lines.push(`- Körperdaten: ${body.join(", ")}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Ausgabe
// ---------------------------------------------------------------------------

const str = (description?: string) => (description ? { type: "string", description } : { type: "string" });
const int = (description?: string) => (description ? { type: "integer", description } : { type: "integer" });
const obj = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

const TRAINING_SCHEMA = obj({
  name: str("Planname"),
  goal: str("Ziel in einem kurzen Satz"),
  description: str("2–3 Sätze zum Aufbau"),
  progression: {
    type: "array",
    items: obj({ label: str("z. B. Woche 1 – Einstieg"), sets_delta: int(), rir_delta: int(), is_deload: { type: "boolean" } }),
  },
  days: {
    type: "array",
    items: obj({
      day_index: int("0 = Montag … 6 = Sonntag"),
      name: str("z. B. Ganzkörper A"),
      notes: str("kurzer Hinweis oder leer"),
      exercises: {
        type: "array",
        items: obj({
          slug: str(), sets: int(), reps_min: int(), reps_max: int(), seconds: int(), rest_seconds: int(), rir: int(),
          notes: str("kurzer Technik-/Anpassungshinweis oder leer"),
        }),
      },
    }),
  },
});

const NUTRITION_SCHEMA = obj({
  name: str("Planname"),
  description: str("2–3 Sätze"),
  days: {
    type: "array",
    items: obj({
      kind: { type: "string", enum: [...DAY_KINDS] },
      name: str("z. B. Trainingstag"),
      weekdays: { type: "array", items: int() },
      kcal: int(), protein_g: int(), carbs_g: int(), fat_g: int(), fiber_g: int(), water_ml: int(),
      notes: str("kurzer Hinweis oder leer"),
      meals: {
        type: "array",
        items: obj({
          slot: { type: "string", enum: [...MEAL_SLOTS] },
          name: str(),
          time: str("HH:MM"),
          items: { type: "array", items: obj({ code: str(), amount: int() }) },
        }),
      },
    }),
  },
});

/** JSON-Schema für die strukturierte Ausgabe (vom Anbieter erzwungen) – je nach Auswahl mit Training und/oder Ernährung. */
export function planOutputSchema(mode: PlanMode) {
  const props: Record<string, unknown> = {
    summary: str("Begründung in 2–4 Sätzen"),
    considerations: { type: "array", items: { type: "string" } },
    medical_flag: { type: "boolean" },
  };
  if (mode !== "nutrition") props.training = TRAINING_SCHEMA;
  if (mode !== "training") props.nutrition = NUTRITION_SCHEMA;
  return obj(props);
}

const s = (n: number) => z.string().max(n);
const i = z.number().int();
const trainingOut = z.object({
  name: s(300), goal: s(600), description: s(2000),
  progression: z.array(z.object({ label: s(200), sets_delta: i, rir_delta: i, is_deload: z.boolean() })).max(20),
  days: z.array(z.object({
    day_index: i, name: s(200), notes: s(1000),
    exercises: z.array(z.object({ slug: s(120), sets: i, reps_min: i, reps_max: i, seconds: i, rest_seconds: i, rir: i, notes: s(600) })).max(20),
  })).max(10),
});
const nutritionOut = z.object({
  name: s(300), description: s(2000),
  days: z.array(z.object({
    kind: z.enum(DAY_KINDS), name: s(200), weekdays: z.array(i).max(14),
    kcal: i, protein_g: i, carbs_g: i, fat_g: i, fiber_g: i, water_ml: i, notes: s(1000),
    meals: z.array(z.object({ slot: z.enum(MEAL_SLOTS), name: s(200), time: s(20), items: z.array(z.object({ code: s(20), amount: z.number() })).max(12) })).max(10),
  })).max(4),
});
export const planAiOutputSchema = z.object({
  summary: s(3000), considerations: z.array(s(600)).max(12), medical_flag: z.boolean(),
  training: trainingOut.optional(), nutrition: nutritionOut.optional(),
});
export type PlanAiOutput = z.infer<typeof planAiOutputSchema>;

// ---------------------------------------------------------------------------
// Normalisierter Entwurf (Anzeige + Übernahme)
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));
const text = (v: string, n: number) => clip(v, n) || null;

export const draftExerciseSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,80}$/),
  sets: z.number().int().min(1).max(10),
  reps_min: z.number().int().min(1).max(100).nullable(),
  reps_max: z.number().int().min(1).max(100).nullable(),
  seconds: z.number().int().min(5).max(7200).nullable(),
  rest_seconds: z.number().int().min(0).max(600).nullable(),
  rir: z.number().int().min(0).max(5).nullable(),
  notes: z.string().max(300).nullable(),
});
export const draftTrainingSchema = z.object({
  name: z.string().trim().min(1).max(120),
  goal: z.string().max(200).nullable(),
  description: z.string().max(1500).nullable(),
  weeks: z.array(z.object({
    label: z.string().max(80).nullable(),
    is_deload: z.boolean(),
    days: z.array(z.object({ day_index: z.number().int().min(0).max(6), name: z.string().min(1).max(80), notes: z.string().max(500).nullable(), exercises: z.array(draftExerciseSchema).min(1).max(20) })).min(1).max(7),
  })).min(1).max(8),
});
export const draftNutritionSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1500).nullable(),
  days: z.array(z.object({
    kind: z.enum(DAY_KINDS),
    name: z.string().min(1).max(80),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    kcal: z.number().int().min(800).max(8000),
    protein_g: z.number().int().min(0).max(600),
    carbs_g: z.number().int().min(0).max(1200),
    fat_g: z.number().int().min(0).max(400),
    fiber_g: z.number().int().min(0).max(150),
    water_ml: z.number().int().min(0).max(8000),
    notes: z.string().max(500).nullable(),
    meals: z.array(z.object({
      slot: z.enum(MEAL_SLOTS),
      name: z.string().min(1).max(80),
      time: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).nullable(),
      items: z.array(z.object({ code: z.string().regex(/^[A-Z0-9]{1,16}$/), amount: z.number().int().min(1).max(3000) })).min(1).max(12),
    })).min(1).max(10),
  })).min(1).max(4),
});
export const planDraftSchema = z.object({
  summary: z.string().max(3000),
  considerations: z.array(z.string().max(600)).max(12),
  medical_flag: z.boolean(),
  training: draftTrainingSchema.nullable(),
  nutrition: draftNutritionSchema.nullable(),
});
export type PlanDraft = z.infer<typeof planDraftSchema>;
export type DraftNutritionDay = z.infer<typeof draftNutritionSchema>["days"][number];

export interface Totals { kcal: number; protein: number; carbs: number; fat: number; fiber: number }
export type Per100 = Pick<CatalogFood, "kcal" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g">;

/** Summe einer Lebensmittelliste aus Werten je 100 g/ml (unbekannte Werte zählen als 0). */
export function sumDay(day: Pick<DraftNutritionDay, "meals">, per100: Map<string, Per100>): Totals {
  const t: Totals = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  for (const m of day.meals) for (const it of m.items) {
    const f = per100.get(it.code);
    if (!f) continue;
    const k = it.amount / 100;
    t.kcal += (f.kcal ?? 0) * k; t.protein += (f.protein_g ?? 0) * k; t.carbs += (f.carbs_g ?? 0) * k; t.fat += (f.fat_g ?? 0) * k; t.fiber += (f.fiber_g ?? 0) * k;
  }
  return t;
}

const roundAmount = (v: number) => (v >= 20 ? Math.max(5, Math.round(v / 5) * 5) : Math.max(1, Math.round(v)));

export interface NormalizeResult { draft: PlanDraft; dropped: { exercises: number; foods: number } }

/**
 * Modellausgabe prüfen und in einen übernehmbaren Entwurf umwandeln:
 * - unbekannte Übungen/Lebensmittel werden entfernt (gezählt), Zahlen begrenzt, Wochen aus der Progression erzeugt;
 * - Mengen je Tagestyp so skaliert, dass die Kalorien zum Zielwert passen (Faktor 0,6–1,6, auf 5 g gerundet).
 */
export function normalizePlanOutput(out: PlanAiOutput, opts: Pick<PlanOptions, "mode" | "weeks" | "daysPerWeek">, exercises: Map<string, Pick<CatalogExercise, "measure">>, foods: Map<string, Per100>): NormalizeResult {
  const dropped = { exercises: 0, foods: 0 };
  let training: PlanDraft["training"] = null;
  if (opts.mode !== "nutrition" && out.training) {
    const t = out.training;
    const seen = new Set<number>();
    const days = t.days
      .filter((d) => d.day_index >= 0 && d.day_index <= 6 && !seen.has(d.day_index) && seen.add(d.day_index))
      .slice(0, 7)
      .map((d) => ({
        day_index: d.day_index,
        name: text(d.name, 80) ?? "Training",
        notes: text(d.notes, 500),
        exercises: d.exercises.flatMap((e) => {
          const meta = exercises.get(e.slug);
          if (!meta) { dropped.exercises++; return []; }
          const timed = meta.measure !== "reps_weight" && meta.measure !== "reps";
          const repsMin = !timed && e.reps_min > 0 ? clamp(e.reps_min, 1, 100) : null;
          const repsMax = !timed && e.reps_max > 0 ? clamp(Math.max(e.reps_max, repsMin ?? 1), 1, 100) : repsMin;
          return [{
            slug: e.slug,
            sets: clamp(e.sets, 1, 8),
            reps_min: repsMin ?? (timed ? null : 8),
            reps_max: repsMax ?? (timed ? null : 12),
            seconds: timed ? clamp(e.seconds > 0 ? e.seconds : 60, 5, 7200) : null,
            rest_seconds: e.rest_seconds > 0 ? clamp(e.rest_seconds, 0, 600) : null,
            rir: e.rir >= 0 ? clamp(e.rir, 0, 5) : null,
            notes: text(e.notes, 300),
          }];
        }).slice(0, 20),
      }))
      .filter((d) => d.exercises.length > 0)
      .sort((a, b) => a.day_index - b.day_index);
    if (days.length) {
      const prog = Array.from({ length: opts.weeks }, (_, w) => t.progression[w] ?? { label: "", sets_delta: 0, rir_delta: 0, is_deload: false });
      training = {
        name: text(t.name, 120) ?? "Trainingsplan",
        goal: text(t.goal, 200),
        description: text(t.description, 1500),
        weeks: prog.map((p, w) => ({
          label: text(p.label, 80),
          is_deload: Boolean(p.is_deload),
          days: days.map((d) => ({
            ...d,
            exercises: d.exercises.map((e) => ({
              ...e,
              sets: w === 0 ? e.sets : clamp(e.sets + clamp(p.sets_delta, -4, 3), 1, 10),
              rir: e.rir == null || w === 0 ? e.rir : clamp(e.rir + clamp(p.rir_delta, -3, 3), 0, 5),
            })),
          })),
        })),
      };
    }
  }

  let nutrition: PlanDraft["nutrition"] = null;
  if (opts.mode !== "training" && out.nutrition) {
    const n = out.nutrition;
    const used = new Set<number>();
    const days = n.days.slice(0, 4).map((d) => {
      const weekdays = [...new Set(d.weekdays.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6 && !used.has(x)))].sort();
      weekdays.forEach((x) => used.add(x));
      const meals = d.meals.slice(0, 10).map((m) => ({
        slot: m.slot,
        name: text(m.name, 80) ?? m.slot,
        time: /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(m.time.trim()) ? m.time.trim() : null,
        items: m.items.flatMap((it) => {
          if (!foods.has(it.code)) { dropped.foods++; return []; }
          return Number.isFinite(it.amount) && it.amount > 0 ? [{ code: it.code, amount: clamp(it.amount, 1, 2000) }] : [];
        }).slice(0, 12),
      })).filter((m) => m.items.length > 0);
      const day = {
        kind: d.kind,
        name: text(d.name, 80) ?? "Tag",
        weekdays,
        kcal: clamp(d.kcal, 800, 8000),
        protein_g: clamp(d.protein_g, 0, 600),
        carbs_g: clamp(d.carbs_g, 0, 1200),
        fat_g: clamp(d.fat_g, 0, 400),
        fiber_g: clamp(d.fiber_g, 0, 150),
        water_ml: clamp(d.water_ml, 0, 8000),
        notes: text(d.notes, 500),
        meals,
      };
      return scaleDayToTarget(day, foods);
    }).filter((d) => d.meals.length > 0 && d.weekdays.length > 0);
    // Nicht vergebene Wochentage dem ersten Tagestyp zuordnen, damit jeder Tag einen Plan hat
    if (days.length) {
      const missing = [0, 1, 2, 3, 4, 5, 6].filter((x) => !used.has(x));
      if (missing.length) days[0].weekdays = [...days[0].weekdays, ...missing].sort();
      nutrition = { name: text(n.name, 120) ?? "Ernährungsplan", description: text(n.description, 1500), days };
    }
  }

  const draft: PlanDraft = {
    summary: clip(out.summary, 3000),
    considerations: out.considerations.map((c) => clip(c, 600)).filter(Boolean).slice(0, 8),
    medical_flag: out.medical_flag,
    training, nutrition,
  };
  return { draft, dropped };
}

/** Mengen eines Tagestyps auf das Kalorienziel skalieren (nur bei mehr als 3 % Abweichung). */
export function scaleDayToTarget<D extends Pick<DraftNutritionDay, "meals" | "kcal">>(day: D, foods: Map<string, Per100>): D {
  const total = sumDay(day, foods).kcal;
  if (total <= 0) return day;
  const factor = Math.min(1.6, Math.max(0.6, day.kcal / total));
  if (Math.abs(factor - 1) <= 0.03) return day;
  return { ...day, meals: day.meals.map((m) => ({ ...m, items: m.items.map((it) => ({ ...it, amount: Math.min(3000, roundAmount(it.amount * factor)) })) })) };
}

/** Alter in vollen Jahren aus dem Geburtsdatum (YYYY-MM-DD). */
export function ageFrom(birthDate: string | null | undefined, today: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [y, m, d] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const age = ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
  return age >= 10 && age <= 110 ? age : null;
}

/** Struktur für save_program_structure (Übungs-IDs der globalen Bibliothek per Slug). */
export function toProgramStructureFromDraft(t: NonNullable<PlanDraft["training"]>, exerciseIds: Map<string, string>) {
  return t.weeks.map((w) => ({
    label: w.label,
    phase: null,
    is_deload: w.is_deload,
    days: w.days.map((d) => ({
      day_index: d.day_index,
      name: d.name,
      is_rest: false,
      notes: d.notes,
      circuits: [],
      exercises: d.exercises.flatMap((e) => {
        const id = exerciseIds.get(e.slug);
        return id ? [{
          exercise_id: id, group_key: null, set_type: "work" as const, warmup_sets: 0, sets: e.sets,
          reps_min: e.reps_min, reps_max: e.reps_max, weight_kg: null, rest_seconds: e.rest_seconds, tempo: null,
          rpe: null, rir: e.rir, duration_seconds: e.seconds, distance_m: null, notes: e.notes,
        }] : [];
      }),
    })),
  }));
}

/** Struktur für save_nutrition_structure (Lebensmittel bereits in die Organisation übernommen). */
export function toNutritionStructureFromDraft(n: NonNullable<PlanDraft["nutrition"]>, foodIds: Map<string, string>) {
  return n.days.map((d) => ({
    name: d.name,
    kind: d.kind,
    weekdays: d.weekdays,
    kcal_target: d.kcal,
    protein_target_g: d.protein_g,
    carbs_target_g: d.carbs_g,
    fat_target_g: d.fat_g,
    fiber_target_g: d.fiber_g,
    water_target_ml: d.water_ml,
    kcal_tolerance_pct: 5,
    macro_tolerance_pct: 10,
    notes: d.notes,
    meals: d.meals.map((m) => ({
      slot: m.slot,
      name: m.name,
      time_hint: m.time,
      notes: null,
      items: m.items.flatMap((it) => {
        const id = foodIds.get(it.code);
        return id ? [{ food_id: id, amount: it.amount, alternative_group: null, notes: null }] : [];
      }),
    })),
  }));
}

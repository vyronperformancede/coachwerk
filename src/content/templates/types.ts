/**
 * Vorlagen-Bibliothek: fertige, eigenständig verfasste Trainings- und Ernährungspläne zum Sofortstarten.
 * Texte immer in allen drei Sprachen (de = Quelle, en, tr). Übungen werden über den Slug der globalen
 * Übungsbibliothek referenziert, Lebensmittel über den BLS-Code der Grunddatenbank (base_foods.source_code).
 * Beim Übernehmen entsteht eine normale, frei bearbeitbare Vorlage der Organisation.
 */
import type { Locale } from "@/i18n/config";
import type { CircuitConfig } from "@/lib/workout/circuit";

export type L10n = Record<Locale, string>;

export type TemplateLevel = "beginner" | "intermediate" | "advanced";
export type TrainingGoal = "muscle" | "strength" | "fatloss" | "health";
export type TrainingLocation = "gym" | "home";

export interface TemplateExercise {
  /** Slug der globalen Übungsbibliothek (exercises.slug, organization_id NULL). */
  slug: string;
  sets: number;
  /** Wiederholungsbereich (für Übungen mit Wiederholungen). */
  reps?: [number, number];
  /** Dauer je Satz in Sekunden (für Zeit-Übungen wie Unterarmstütz oder Cardio). */
  seconds?: number;
  rest?: number;
  rir?: number;
  rpe?: number;
  warmup?: number;
  /** Gleicher Schlüssel = Supersatz/Zirkel. */
  group?: string;
  note?: L10n;
}

export interface TemplateDay {
  /** 0 = Montag … 6 = Sonntag */
  day: number;
  name: L10n;
  notes?: L10n;
  /** Zirkel-Einstellungen je Gruppe (TemplateExercise.group) */
  circuits?: CircuitConfig[];
  exercises: TemplateExercise[];
}

export interface TemplateWeek {
  label?: L10n;
  phase?: L10n;
  deload?: boolean;
  days: TemplateDay[];
}

export interface TrainingTemplate {
  kind: "training";
  slug: string;
  level: TemplateLevel;
  goal: TrainingGoal;
  location: TrainingLocation;
  daysPerWeek: number;
  minutes: number;
  name: L10n;
  summary: L10n;
  description: L10n;
  goalText: L10n;
  weeks: TemplateWeek[];
}

export type NutritionGoal = "fatloss" | "muscle" | "balanced" | "vegetarian";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack" | "pre_workout" | "post_workout" | "other";

export interface TemplateMealItem {
  /** BLS-Code der Grunddatenbank (base_foods.source_code). */
  code: string;
  /** Menge in g bzw. ml der Lebensmittel-Einheit. */
  amount: number;
}

export interface TemplateMeal {
  slot: MealSlot;
  time: string;
  name: L10n;
  notes?: L10n;
  items: TemplateMealItem[];
}

export interface TemplateNutritionDay {
  name: L10n;
  kind: "training" | "rest" | "custom";
  weekdays: number[];
  targets: { kcal: number; protein: number; carbs: number; fat: number; fiber: number; water: number };
  notes?: L10n;
  meals: TemplateMeal[];
}

export interface NutritionTemplate {
  kind: "nutrition";
  slug: string;
  goal: NutritionGoal;
  /** Richtwert für die Kartenansicht (kcal des ersten Tagestyps). */
  kcal: number;
  vegetarian: boolean;
  name: L10n;
  summary: L10n;
  description: L10n;
  days: TemplateNutritionDay[];
}

export type LibraryTemplate = TrainingTemplate | NutritionTemplate;

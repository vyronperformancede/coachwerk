/**
 * Öffentliche Fitness-Rechner (Kalorienbedarf, Makros, Körperfett).
 * Reine Funktionen ohne Seiteneffekte: Die Rechner laufen vollständig im Browser, nichts wird gespeichert.
 * Alle Ergebnisse sind Schätzwerte für gesunde Erwachsene – keine medizinische Beratung.
 */

export type Sex = "male" | "female";
export type Goal = "lose" | "maintain" | "gain";

export const sexes = ["female", "male"] as const satisfies readonly Sex[];
export const goals = ["lose", "maintain", "gain"] as const satisfies readonly Goal[];

/** Aktivitätsfaktoren (PAL) für den Gesamtumsatz. */
export const activityFactors = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryActive: 1.9 } as const;
export type ActivityLevel = keyof typeof activityFactors;
export const activityLevels = Object.keys(activityFactors) as ActivityLevel[];

/** Gültige Eingabebereiche (Formeln sind für Erwachsene validiert). */
export const calcLimits = {
  age: { min: 18, max: 99 },
  heightCm: { min: 120, max: 230 },
  weightKg: { min: 35, max: 300 },
  neckCm: { min: 20, max: 70 },
  waistCm: { min: 40, max: 200 },
  hipCm: { min: 50, max: 200 },
  kcal: { min: 1000, max: 6000 },
  proteinPerKg: { min: 1.2, max: 2.4 },
  fatPercent: { min: 20, max: 40 },
} as const;
export type LimitKey = keyof typeof calcLimits;

/** Zahl aus einer Eingabe („72,5“ oder „72.5“) innerhalb des erlaubten Bereichs, sonst null. */
export function parseInput(raw: string | number | null | undefined, key: LimitKey): number | null {
  if (raw == null) return null;
  const n = typeof raw === "number" ? raw : Number(String(raw).trim().replace(",", "."));
  if (!Number.isFinite(n) || String(raw).trim() === "") return null;
  const { min, max } = calcLimits[key];
  return n >= min && n <= max ? n : null;
}

/** Rundet auf ein Vielfaches von step (step ≥ 1) bzw. auf 1/step-Dezimalen (step < 1) ohne Gleitkomma-Reste. */
const round = (n: number, step = 1) => (step < 1 ? Math.round(n / step) / Math.round(1 / step) : Math.round(n / step) * step);

// ── Kalorienbedarf ───────────────────────────────────────────────

export interface BodyInput { sex: Sex; age: number; heightCm: number; weightKg: number }

/** Grundumsatz nach Mifflin-St Jeor (1990). */
export function bmrMifflinStJeor({ sex, age, heightCm, weightKg }: BodyInput): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
}

/** Zielaufschlag bzw. -abzug auf den Gesamtumsatz (moderat, bewusst ohne Crash-Diät). */
export const goalAdjustment: Record<Goal, number> = { lose: -0.15, maintain: 0, gain: 0.1 };

export interface CalorieResult { bmr: number; tdee: number; targets: Record<Goal, number> }

/** Grundumsatz, Gesamtumsatz und Kalorienziele (auf 10 kcal gerundet). Das Abnehm-Ziel liegt nie unter dem Grundumsatz. */
export function calorieNeeds(input: BodyInput & { activity: ActivityLevel }): CalorieResult {
  const bmr = bmrMifflinStJeor(input);
  const tdee = bmr * activityFactors[input.activity];
  const target = (g: Goal) => round(Math.max(bmr, tdee * (1 + goalAdjustment[g])), 10);
  return { bmr: round(bmr, 10), tdee: round(tdee, 10), targets: { lose: target("lose"), maintain: target("maintain"), gain: target("gain") } };
}

// ── Makronährstoffe ──────────────────────────────────────────────

/** Voreinstellungen je Ziel: Protein in g je kg Körpergewicht, Fett als Anteil der Kalorien. */
export const macroDefaults: Record<Goal, { proteinPerKg: number; fatPercent: number }> = {
  lose: { proteinPerKg: 2.0, fatPercent: 25 },
  maintain: { proteinPerKg: 1.6, fatPercent: 30 },
  gain: { proteinPerKg: 1.8, fatPercent: 25 },
};

export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

export interface MacroResult {
  protein: number; fat: number; carbs: number;
  /** Anteile an den Kalorien in Prozent (gerundet, Summe ≈ 100) */
  percent: { protein: number; fat: number; carbs: number };
  /** true, wenn Protein und Fett die Kalorien bereits ausschöpfen (Kohlenhydrate auf 0 begrenzt) */
  carbsCapped: boolean;
}

/** Makroverteilung: Protein nach Körpergewicht, Fett als Kalorienanteil, Rest Kohlenhydrate (Gramm gerundet). */
export function macroSplit({ kcal, weightKg, proteinPerKg, fatPercent }: { kcal: number; weightKg: number; proteinPerKg: number; fatPercent: number }): MacroResult {
  const protein = round(weightKg * proteinPerKg);
  const fat = round((kcal * fatPercent) / 100 / KCAL_PER_G.fat);
  const rest = kcal - protein * KCAL_PER_G.protein - fat * KCAL_PER_G.fat;
  const carbs = Math.max(0, round(rest / KCAL_PER_G.carbs));
  const pct = (g: number, per: number) => round(((g * per) / kcal) * 100);
  return {
    protein, fat, carbs,
    percent: { protein: pct(protein, KCAL_PER_G.protein), fat: pct(fat, KCAL_PER_G.fat), carbs: pct(carbs, KCAL_PER_G.carbs) },
    carbsCapped: rest < 0,
  };
}

// ── Körperfett ───────────────────────────────────────────────────

export interface BodyFatInput { sex: Sex; heightCm: number; neckCm: number; waistCm: number; hipCm?: number | null; weightKg?: number | null }

export const bodyFatCategories = ["essential", "athletes", "fitness", "average", "high"] as const;
export type BodyFatCategory = (typeof bodyFatCategories)[number];

/** Untergrenzen der Kategorien in Prozent (American Council on Exercise). */
export const bodyFatCategoryFloors: Record<Sex, Record<BodyFatCategory, number>> = {
  male: { essential: 0, athletes: 6, fitness: 14, average: 18, high: 25 },
  female: { essential: 0, athletes: 14, fitness: 21, average: 25, high: 32 },
};

export function bodyFatCategory(sex: Sex, percent: number): BodyFatCategory {
  const floors = bodyFatCategoryFloors[sex];
  return [...bodyFatCategories].reverse().find((c) => percent >= floors[c]) ?? "essential";
}

export interface BodyFatResult { percent: number; category: BodyFatCategory; fatMassKg: number | null; leanMassKg: number | null }

/**
 * Körperfettanteil nach der US-Navy-Umfangsmethode (Hodgdon & Beckett 1984, metrische Form).
 * Frauen brauchen zusätzlich den Hüftumfang. Ungültige Kombinationen (z. B. Taille ≤ Hals) ergeben null.
 */
export function bodyFatNavy({ sex, heightCm, neckCm, waistCm, hipCm, weightKg }: BodyFatInput): BodyFatResult | null {
  let raw: number;
  if (sex === "male") {
    if (waistCm - neckCm <= 0) return null;
    raw = 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
  } else {
    if (!hipCm || waistCm + hipCm - neckCm <= 0) return null;
    raw = 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm)) - 450;
  }
  if (!Number.isFinite(raw) || raw < 2 || raw > 70) return null;
  const percent = round(raw, 0.1);
  const fatMassKg = weightKg ? round((weightKg * percent) / 100, 0.1) : null;
  return { percent, category: bodyFatCategory(sex, percent), fatMassKg, leanMassKg: weightKg && fatMassKg != null ? round(weightKg - fatMassKg, 0.1) : null };
}

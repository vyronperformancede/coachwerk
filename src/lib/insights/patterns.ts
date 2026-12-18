/* -------------------------------------------------------------------------
 * Einblicke ohne KI: persönliche Zusammenhänge (N1) und Plateau-Detektiv (N2).
 * Reine Regeln über die eigenen Tagesdaten; keine medizinischen Aussagen.
 * ----------------------------------------------------------------------- */

export interface DayData {
  date: string;
  /** Tagesform 1–5 */
  mood: number | null; energy: number | null; sleep: number | null;
  /** Schlaf in Minuten (Erholung) */
  sleepMin: number | null;
  /** Ernährung (nur Tage mit Einträgen) */
  kcal: number | null; protein: number | null;
  /** Training: bewegtes Gewicht (kg) und ob trainiert wurde */
  volume: number | null; trained: boolean;
  waterMl: number | null;
}

export type PatternKey = "sleepVolume" | "trainMood" | "sleepKcal" | "weekendKcal" | "waterEnergy" | "trainEnergy";

export interface Pattern {
  key: PatternKey;
  /** Größe des Unterschieds (für die Sortierung) */
  strength: number;
  params: Record<string, number>;
}

export const MIN_GROUP = 4;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const goodSleep = (d: DayData) => (d.sleep != null ? d.sleep >= 4 : d.sleepMin != null ? d.sleepMin >= 420 : null);
const badSleep = (d: DayData) => (d.sleep != null ? d.sleep <= 2 : d.sleepMin != null ? d.sleepMin < 390 : null);
const isWeekend = (iso: string) => { const w = new Date(`${iso}T12:00:00Z`).getUTCDay(); return w === 0 || w === 6; };

function split<T>(days: DayData[], a: (d: DayData) => boolean | null, b: (d: DayData) => boolean | null, val: (d: DayData) => T | null) {
  const A: T[] = [], B: T[] = [];
  for (const d of days) {
    const v = val(d);
    if (v == null) continue;
    if (a(d)) A.push(v); else if (b(d)) B.push(v);
  }
  return [A, B] as const;
}

/** Findet Zusammenhänge in den eigenen Daten (je Gruppe mind. 4 Tage, nur deutliche Unterschiede). */
export function findPatterns(days: DayData[]): Pattern[] {
  const out: Pattern[] = [];
  // 1) Gute vs. schlechte Nacht → bewegtes Gewicht im Training
  {
    const [g, b] = split(days, (d) => goodSleep(d), (d) => badSleep(d), (d) => (d.trained && d.volume ? d.volume : null));
    if (g.length >= MIN_GROUP && b.length >= MIN_GROUP && mean(b) > 0) {
      const pct = Math.round((mean(g) / mean(b) - 1) * 100);
      if (pct >= 10) out.push({ key: "sleepVolume", strength: pct, params: { pct, good: g.length, bad: b.length } });
    }
  }
  // 2) Trainingstag vs. Ruhetag → Stimmung
  {
    const [t, r] = split(days, (d) => d.trained, (d) => !d.trained, (d) => d.mood);
    if (t.length >= MIN_GROUP && r.length >= MIN_GROUP) {
      const diff = Math.round((mean(t) - mean(r)) * 10) / 10;
      if (diff >= 0.4) out.push({ key: "trainMood", strength: diff * 25, params: { diff } });
    }
  }
  // 3) Trainingstag vs. Ruhetag → Energie
  {
    const [t, r] = split(days, (d) => d.trained, (d) => !d.trained, (d) => d.energy);
    if (t.length >= MIN_GROUP && r.length >= MIN_GROUP) {
      const diff = Math.round((mean(t) - mean(r)) * 10) / 10;
      if (diff >= 0.4) out.push({ key: "trainEnergy", strength: diff * 22, params: { diff } });
    }
  }
  // 4) Schlechte vs. gute Nacht → gegessene Kalorien
  {
    const [b, g] = split(days, (d) => badSleep(d), (d) => goodSleep(d), (d) => d.kcal);
    if (b.length >= MIN_GROUP && g.length >= MIN_GROUP) {
      const kcal = Math.round((mean(b) - mean(g)) / 10) * 10;
      if (kcal >= 150) out.push({ key: "sleepKcal", strength: kcal / 10, params: { kcal } });
    }
  }
  // 5) Wochenende vs. Werktag → Kalorien
  {
    const [we, wd] = split(days, (d) => isWeekend(d.date), (d) => !isWeekend(d.date), (d) => d.kcal);
    if (we.length >= MIN_GROUP - 1 && wd.length >= MIN_GROUP) {
      const kcal = Math.round((mean(we) - mean(wd)) / 10) * 10;
      if (kcal >= 200) out.push({ key: "weekendKcal", strength: kcal / 10, params: { kcal } });
    }
  }
  // 6) Viel vs. wenig getrunken (≥ 2 l / < 1,5 l) → Energie
  {
    const [hi, lo] = split(days, (d) => (d.waterMl ?? 0) >= 2000, (d) => d.waterMl != null && d.waterMl < 1500, (d) => d.energy);
    if (hi.length >= MIN_GROUP && lo.length >= MIN_GROUP) {
      const diff = Math.round((mean(hi) - mean(lo)) * 10) / 10;
      if (diff >= 0.4) out.push({ key: "waterEnergy", strength: diff * 20, params: { diff } });
    }
  }
  return out.sort((a, b) => b.strength - a.strength);
}

// ---------- N2: Plateau-Detektiv ----------
export interface WeighIn { date: string; kg: number }

/** Steigung in kg pro Woche (lineare Regression). */
export function weeklySlope(points: WeighIn[]): number {
  if (points.length < 2) return 0;
  const xs = points.map((p) => Date.parse(`${p.date}T12:00:00Z`) / 86_400_000);
  const ys = points.map((p) => p.kg);
  const mx = mean(xs), my = mean(ys);
  const num = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  return den ? (num / den) * 7 : 0;
}

export const PLATEAU_MIN_DAYS = 14;
export const PLATEAU_MAX_SLOPE = 0.15;

export interface Plateau { days: number; slope: number; from: string }

/** Plateau: mind. 4 Wiegungen über mind. 14 Tage, Veränderung unter 0,15 kg pro Woche. */
export function detectPlateau(points: WeighIn[], today: string): Plateau | null {
  const list = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const cutoff = new Date(`${today}T12:00:00Z`); cutoff.setUTCDate(cutoff.getUTCDate() - 28);
  const recent = list.filter((p) => p.date >= cutoff.toISOString().slice(0, 10));
  if (recent.length < 4) return null;
  const span = Math.round((Date.parse(recent.at(-1)!.date) - Date.parse(recent[0].date)) / 86_400_000);
  if (span < PLATEAU_MIN_DAYS) return null;
  const slope = weeklySlope(recent);
  return Math.abs(slope) < PLATEAU_MAX_SLOPE ? { days: span, slope: Math.round(slope * 100) / 100, from: recent[0].date } : null;
}

export type CauseKey = "logging" | "weekend" | "nearGoal" | "protein" | "lessTraining" | "sleep";
export interface Cause { key: CauseKey; params: Record<string, number> }

/**
 * Mögliche Gründe für ein Plateau: Vergleich des Plateau-Zeitraums (`now`) mit den 4 Wochen davor (`before`).
 */
export function plateauCauses(now: DayData[], before: DayData[], goals: { kcal: number | null; protein: number | null }): Cause[] {
  const out: Cause[] = [];
  const logged = now.filter((d) => d.kcal != null);
  if (now.length && logged.length / now.length < 0.7) out.push({ key: "logging", params: { logged: logged.length, days: now.length } });
  const we = logged.filter((d) => isWeekend(d.date)), wd = logged.filter((d) => !isWeekend(d.date));
  if (we.length >= 2 && wd.length >= 3) {
    const kcal = Math.round((mean(we.map((d) => d.kcal!)) - mean(wd.map((d) => d.kcal!))) / 10) * 10;
    if (kcal >= 300) out.push({ key: "weekend", params: { kcal } });
  }
  if (goals.kcal && logged.length >= 5) {
    const avg = Math.round(mean(logged.map((d) => d.kcal!)) / 10) * 10;
    if (avg >= goals.kcal - 100) out.push({ key: "nearGoal", params: { avg, goal: goals.kcal } });
  }
  const prot = logged.filter((d) => d.protein != null);
  if (goals.protein && prot.length >= 5) {
    const avg = Math.round(mean(prot.map((d) => d.protein!)));
    if (avg < goals.protein * 0.8) out.push({ key: "protein", params: { avg, goal: goals.protein } });
  }
  const tNow = now.filter((d) => d.trained).length, tBefore = before.filter((d) => d.trained).length;
  if (tBefore >= 4 && tNow <= tBefore * 0.7) out.push({ key: "lessTraining", params: { now: tNow, before: tBefore } });
  const sNow = now.map((d) => d.sleep).filter((x): x is number => x != null), sBefore = before.map((d) => d.sleep).filter((x): x is number => x != null);
  if (sNow.length >= 5 && sBefore.length >= 5 && mean(sBefore) - mean(sNow) >= 0.5) {
    out.push({ key: "sleep", params: { now: Math.round(mean(sNow) * 10) / 10, before: Math.round(mean(sBefore) * 10) / 10 } });
  }
  return out;
}

// ---------- N18: Kleidungs-Ziel ----------
/** Fortschritt 0–100 % vom Start- zum Zielwert (auch bei Zunahme, z. B. Arm). */
export function clothingProgress(start: number, target: number, current: number | null): number {
  if (current == null || start === target) return 0;
  return Math.max(0, Math.min(100, Math.round(((start - current) / (start - target)) * 100)));
}

/**
 * Wochen-Video („Deine Woche“): Wochenwahl, Kennzahlen, Vergleich zur Vorwoche und Ablauf der Szenen
 * (reine Funktionen, getestet). Datenschutz: Werte werden serverseitig aus den eigenen Daten berechnet;
 * das Gewicht ist nie vorausgewählt und nur als Veränderung zu sehen, keine Gesundheitswerte
 * (Labor, Zyklus, Körperfett, Fotos). Das Video entsteht im Browser und wird nirgends gespeichert.
 */
import { addDays, weekStart } from "@/lib/habits";

export const WEEK_STATS = ["workouts", "minutes", "volume_kg", "records", "activities", "activity_km", "habits", "nutrition_days", "badges", "streak", "weight"] as const;
export type WeekStat = (typeof WEEK_STATS)[number];
/** Höchstens so viele Kennzahlen im Video (je eine Szene) */
export const MAX_WEEK_STATS = 5;
/** Wie viele abgeschlossene Wochen zurück angeboten werden (zusätzlich zur laufenden Woche) */
export const WEEKS_BACK = 4;
/** Nie automatisch vorausgewählt (persönlich; nur auf ausdrücklichen Wunsch im Video) */
export const OPT_IN_STATS: readonly WeekStat[] = ["weight"];

export interface WeekBest { name: string; weight: number }
export interface WeekValues {
  /** Wert je Kennzahl; null = keine Daten (wird nicht angeboten) */
  values: Record<WeekStat, number | null>;
  /** Vorwoche zum Vergleich (nur für zählbare Kennzahlen) */
  previous: Partial<Record<WeekStat, number | null>>;
  /** Bester neuer Bestwert der Woche (Übung + Gewicht), falls vorhanden */
  best: WeekBest | null;
}

/** Montag der Woche, die standardmäßig gezeigt wird: die zuletzt abgeschlossene Woche. */
export function defaultWeek(today: string): string {
  return addDays(weekStart(today), -7);
}

/** Angebotene Wochen (Montage): laufende Woche und die letzten abgeschlossenen Wochen, neueste zuerst. */
export function weekOptions(today: string): string[] {
  const current = weekStart(today);
  return Array.from({ length: WEEKS_BACK + 1 }, (_, i) => addDays(current, -7 * i));
}

/** Woche aus der URL prüfen (nur angebotene Montage), sonst Standardwoche. */
export function pickWeek(raw: unknown, today: string): string {
  const s = typeof raw === "string" ? raw : "";
  return weekOptions(today).includes(s) ? s : defaultWeek(today);
}

export function weekEnd(monday: string): string {
  return addDays(monday, 6);
}

/** Läuft die gewählte Woche noch (heute liegt in ihr)? */
export function isRunningWeek(monday: string, today: string): boolean {
  return weekStart(today) === monday;
}

/** Hinweis auf der Startseite: montags bis mittwochs für die Vorwoche. */
export function isTeaserDay(today: string): boolean {
  const d = new Date(`${today}T12:00:00Z`).getUTCDay();
  return d >= 1 && d <= 3;
}

/**
 * Für den Systemjob: Montag der Vorwoche, wenn jetzt (Ortszeit) der Hinweis fällig ist – montags ab 9 Uhr
 * bis Mittwoch (Nachholen, falls der Job ausfiel); sonst null.
 */
export function weekRecapDue(localDate: string, localHour: number): string | null {
  const d = new Date(`${localDate}T12:00:00Z`).getUTCDay();
  if (d === 1 && localHour < 9) return null;
  if (d < 1 || d > 3) return null;
  return defaultWeek(localDate);
}

/** Nicht vorhandene Werte (0, negativ bei Zählwerten, NaN) als null; Gewicht darf negativ sein, aber nicht 0. */
export function cleanValues(raw: Partial<Record<WeekStat, number | null | undefined>>): Record<WeekStat, number | null> {
  const out = Object.fromEntries(WEEK_STATS.map((k) => [k, null])) as Record<WeekStat, number | null>;
  for (const k of WEEK_STATS) {
    const v = raw[k];
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    if (k === "weight" ? v === 0 : v <= 0) continue;
    if (k === "streak" && v < 2) continue;
    out[k] = v;
  }
  return out;
}

/** Vorauswahl: verfügbare Kennzahlen in fester Reihenfolge, ohne Opt-in-Werte, höchstens MAX_WEEK_STATS. */
export function defaultSelection(values: Record<WeekStat, number | null>): WeekStat[] {
  // Strecke ersetzt die Anzahl der Aktivitäten, wenn beides da ist (sonst doppelt)
  return WEEK_STATS.filter((k) => values[k] !== null && !OPT_IN_STATS.includes(k) && !(k === "activities" && values.activity_km !== null))
    .slice(0, MAX_WEEK_STATS);
}

/** Auswahl aus der URL bzw. dem Formular: nur bekannte, verfügbare Kennzahlen, Reihenfolge wie WEEK_STATS. */
export function parseSelection(raw: string | undefined, values: Record<WeekStat, number | null>): WeekStat[] {
  const set = new Set((raw ?? "").slice(0, 200).split(","));
  return WEEK_STATS.filter((k) => set.has(k) && values[k] !== null).slice(0, MAX_WEEK_STATS);
}

export type Trend = "up" | "down" | "same" | null;
/** Vergleich zur Vorwoche für zählbare Kennzahlen (nicht für Gewicht, Serie, Abzeichen, Bestwerte). */
export function trendOf(key: WeekStat, now: number | null, before: number | null | undefined): { trend: Trend; diff: number } {
  if (now === null || ["weight", "streak", "badges", "records"].includes(key)) return { trend: null, diff: 0 };
  const prev = before ?? 0;
  if (prev <= 0) return { trend: null, diff: 0 };
  const diff = Math.round((now - prev) * 10) / 10;
  return { trend: diff > 0 ? "up" : diff < 0 ? "down" : "same", diff };
}

/** Bewegtes Gewicht: ab 1.000 kg in Tonnen (eine Nachkommastelle), imperial in lb. */
export function volumeDisplay(kg: number, unitSystem: "metric" | "imperial"): { value: number; unit: "kg" | "t" | "lb"; digits: number } {
  if (unitSystem === "imperial") return { value: Math.round(kg * 2.20462), unit: "lb", digits: 0 };
  return kg >= 1000 ? { value: Math.round(kg / 100) / 10, unit: "t", digits: 1 } : { value: Math.round(kg), unit: "kg", digits: 0 };
}

// ---------------------------------------------------------------------------
// Ablauf des Videos (Szenen und Zeiten)
// ---------------------------------------------------------------------------

export const SCENE_SECONDS = { intro: 2.4, stat: 2.6, outro: 3.4 } as const;
export const FADE_SECONDS = 0.35;

export type Scene = { kind: "intro" } | { kind: "stat"; key: WeekStat; index: number } | { kind: "outro" };

export function scenesFor(stats: WeekStat[]): Scene[] {
  return [{ kind: "intro" }, ...stats.map((key, index) => ({ kind: "stat" as const, key, index })), { kind: "outro" }];
}

export function sceneSeconds(s: Scene): number {
  return SCENE_SECONDS[s.kind];
}

export function totalSeconds(scenes: Scene[]): number {
  return scenes.reduce((sum, s) => sum + sceneSeconds(s), 0);
}

/** Szene zum Zeitpunkt t (Sekunden) und lokale Zeit in der Szene. Nach dem Ende bleibt die letzte Szene stehen. */
export function sceneAt(scenes: Scene[], t: number): { scene: Scene; index: number; local: number; duration: number } {
  let start = 0;
  for (let i = 0; i < scenes.length; i += 1) {
    const d = sceneSeconds(scenes[i]);
    if (t < start + d || i === scenes.length - 1) return { scene: scenes[i], index: i, local: Math.min(Math.max(0, t - start), d), duration: d };
    start += d;
  }
  throw new Error("no_scenes");
}

/** Weiches Abbremsen (0…1) */
export function easeOut(p: number): number {
  const x = Math.min(1, Math.max(0, p));
  return 1 - (1 - x) ** 3;
}

/** Hochzählen eines Werts: in den ersten 60 % der Szene von 0 auf den Zielwert. */
export function countUp(target: number, local: number, duration: number, digits = 0): number {
  const p = easeOut(local / (duration * 0.6));
  const f = 10 ** digits;
  return Math.round(target * p * f) / f;
}

/** Deckkraft der Szene: kurzes Ein- und Ausblenden (nicht am Anfang des Videos, Ende bleibt stehen). */
export function sceneAlpha(local: number, duration: number, first: boolean, last: boolean): number {
  if (!first && local < FADE_SECONDS) return local / FADE_SECONDS;
  if (!last && local > duration - FADE_SECONDS) return Math.max(0, (duration - local) / FADE_SECONDS);
  return 1;
}

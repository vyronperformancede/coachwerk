/** Hilfsfunktionen für Zeiten, Pace und Wettkampfprognosen (Riegel-Formel). Reine Funktionen, Client und Server. */

export const RACE_DISTANCES = { "5k": 5000, "10k": 10000, half: 21097.5, marathon: 42195 } as const;
export type RaceKey = keyof typeof RACE_DISTANCES;
export const RACE_KEYS = Object.keys(RACE_DISTANCES) as RaceKey[];

/** Bestzeiten-Strecken (inkl. 1 km); Schlüssel wie in activities.best_efforts. */
export const EFFORT_DISTANCES = { "1k": 1000, ...RACE_DISTANCES } as const;
export type EffortKey = keyof typeof EFFORT_DISTANCES;
export const EFFORT_KEYS = Object.keys(EFFORT_DISTANCES) as EffortKey[];

/** Sekunden → "m:ss" oder "h:mm:ss". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Pace in Sekunden je km → "m:ss". */
export function formatPace(secPerKm: number): string {
  return formatDuration(secPerKm);
}

export function paceOf(seconds: number, meters: number): number | null {
  if (!(seconds > 0) || !(meters > 0)) return null;
  return seconds / (meters / 1000);
}

/**
 * "1:52:30", "52:30", "52" (Minuten) oder "1h 52m" → Sekunden. Ungültig → null.
 */
export function parseDuration(input: string): number | null {
  const v = input.trim().replace(",", ".");
  if (!v) return null;
  const hm = /^(\d{1,2})\s*h(?:\s*(\d{1,2})\s*m(?:in)?)?$/i.exec(v);
  if (hm) return Number(hm[1]) * 3600 + Number(hm[2] ?? 0) * 60;
  const parts = v.split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  const nums = parts.map(Number);
  let s: number;
  if (nums.length === 1) s = nums[0] * 60;
  else if (nums.length === 2) s = nums[0] * 60 + nums[1];
  else s = nums[0] * 3600 + nums[1] * 60 + nums[2];
  if (nums.length > 1 && nums.slice(1).some((n) => n >= 60)) return null;
  return Number.isFinite(s) && s > 0 ? Math.round(s) : null;
}

/** Riegel: t2 = t1 · (d2/d1)^1.06 */
export function riegel(timeS: number, fromM: number, toM: number, k = 1.06): number {
  return timeS * Math.pow(toM / fromM, k);
}

export interface Effort { distanceM: number; timeS: number; date: string }

/**
 * Wettkampfprognose: schnellste Riegel-Hochrechnung aus Läufen ab 3 km.
 * Kurze Läufe werden nicht auf sehr viel längere Strecken hochgerechnet (Faktor ≤ 15).
 */
export function predictRace(efforts: readonly Effort[], targetM: number): { timeS: number; from: Effort } | null {
  let best: { timeS: number; from: Effort } | null = null;
  for (const e of efforts) {
    if (e.distanceM < 3000 || e.timeS <= 0) continue;
    if (targetM / e.distanceM > 15) continue;
    // Plausibilität: schneller als 2:30 min/km ist kein realistischer Lauf
    if (e.timeS / (e.distanceM / 1000) < 150) continue;
    const t = riegel(e.timeS, e.distanceM, targetM);
    if (!best || t < best.timeS) best = { timeS: t, from: e };
  }
  return best;
}

/**
 * Bestzeiten aus einem Lauf ohne GPS-Spur: zählt nur, wenn die Strecke die Bestzeit-Distanz um höchstens 3 % übersteigt
 * (die Zeit wird anteilig umgerechnet). Mit GPX werden die schnellsten Abschnitte direkt aus der Spur bestimmt.
 */
export function manualBestEfforts(distanceM: number, timeS: number): Partial<Record<EffortKey, number>> {
  const out: Partial<Record<EffortKey, number>> = {};
  for (const key of EFFORT_KEYS) {
    const d = EFFORT_DISTANCES[key];
    if (distanceM >= d && distanceM <= d * 1.03) out[key] = Math.round(timeS * (d / distanceM));
  }
  return out;
}

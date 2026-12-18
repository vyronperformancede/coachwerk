/**
 * Deload-Vorschlag (Entlastungswoche) aus vorhandenen Daten, regelbasiert und erklärbar:
 * Trainingswochen am Stück, Anstrengung (RPE), Volumensprung, rote Tage der Erholungsampel
 * und Abstand zur letzten Entlastung. Ab 3 Punkten wird eine leichtere Woche vorgeschlagen.
 */
export interface DeloadWeek {
  /** Montag der Woche (YYYY-MM-DD) */
  week: string;
  sessions: number;
  /** Summe Gewicht × Wiederholungen der Arbeitssätze */
  volume: number;
  /** Durchschnitt der Anstrengung (RPE 1–10) der Woche, null ohne Angaben */
  rpe: number | null;
}

export type DeloadReason = "streak" | "rpe" | "rpeRise" | "volumeJump" | "recovery" | "sinceDeload";

export interface DeloadInput {
  /** Abgeschlossene Wochen, älteste zuerst, ohne die laufende Woche */
  weeks: DeloadWeek[];
  /** Rote Tage der Erholungsampel in den letzten 7 Tagen */
  redDays: number;
  /** Wochen seit der letzten Entlastung (null = noch nie) */
  weeksSinceDeload: number | null;
}

export const DELOAD_THRESHOLD = 3;
/** Entlastung: Gewichte −10 % und ein Arbeitssatz weniger je Übung */
export const DELOAD_WEIGHT_CUT = 10;
export const DELOAD_DROP_SETS = 1;

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function deloadAdvice({ weeks, redDays, weeksSinceDeload }: DeloadInput) {
  const reasons: DeloadReason[] = [];
  let score = 0;
  // Trainingswochen am Stück (mind. 2 Trainings), von der letzten Woche rückwärts
  let streak = 0;
  for (let i = weeks.length - 1; i >= 0 && weeks[i].sessions >= 2; i--) streak++;
  if (streak >= 5) { reasons.push("streak"); score += streak >= 7 ? 2 : 1; }
  const last2 = avg(weeks.slice(-2).map((w) => w.rpe).filter((x): x is number => x !== null));
  const before = avg(weeks.slice(-6, -2).map((w) => w.rpe).filter((x): x is number => x !== null));
  if (last2 !== null && last2 >= 8.5) { reasons.push("rpe"); score += 1; }
  if (last2 !== null && before !== null && last2 - before >= 0.8) { reasons.push("rpeRise"); score += 1; }
  const lastVol = weeks.at(-1)?.volume ?? 0;
  const prevVol = avg(weeks.slice(-4, -1).map((w) => w.volume).filter((v) => v > 0));
  if (prevVol && lastVol > prevVol * 1.2) { reasons.push("volumeJump"); score += 1; }
  if (redDays >= 2) { reasons.push("recovery"); score += redDays >= 3 ? 2 : 1; }
  const since = weeksSinceDeload ?? streak;
  if (since >= 8) { reasons.push("sinceDeload"); score += 1; }
  // Erst ab 4 Trainingswochen am Stück sinnvoll
  return { suggest: streak >= 4 && score >= DELOAD_THRESHOLD, score, reasons, streak };
}

/** Montag (YYYY-MM-DD) zu einem Datum. */
export function mondayOf(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

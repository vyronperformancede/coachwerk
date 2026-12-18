/** Aufwärm-Rechner: Aufwärmsätze aus dem Arbeitsgewicht (reine Berechnung, ohne UI). */
export interface WarmupSet { kg: number; reps: number }

const round = (kg: number, step: number) => Math.round(kg / step) * step;

/**
 * Klassische Rampe: leere Stange, dann etwa 40, 60, 80 und 90 % des Arbeitsgewichts
 * mit sinkenden Wiederholungen. Leichte Gewichte bekommen weniger Stufen.
 * barKg 0 = Kurzhantel oder Maschine (ohne Stangen-Satz).
 */
export function warmupSets(workKg: number, barKg = 20, step = 2.5): WarmupSet[] {
  if (!Number.isFinite(workKg) || workKg <= 0) return [];
  const s = step > 0 ? step : 2.5;
  let ramp: [number, number][];
  if (workKg >= 100) ramp = [[0.4, 5], [0.6, 3], [0.8, 2], [0.9, 1]];
  else if (workKg >= 60) ramp = [[0.4, 5], [0.6, 3], [0.8, 2]];
  else if (workKg >= 30) ramp = [[0.5, 6], [0.75, 3]];
  else ramp = [[0.5, 8]];
  const out: WarmupSet[] = [];
  if (barKg > 0 && workKg - barKg >= 20) out.push({ kg: barKg, reps: 10 });
  for (const [pct, reps] of ramp) {
    const kg = Math.max(barKg, round(workKg * pct, s));
    const last = out.at(-1)?.kg ?? -1;
    if (kg <= last || kg >= workKg) continue;
    out.push({ kg, reps });
  }
  return out;
}

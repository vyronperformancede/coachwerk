/**
 * Gewohnheiten: Fälligkeit, Erfüllung, Wochenfortschritt und optionale Serien.
 * Wochentage: 0 = Montag … 6 = Sonntag.
 */
export interface HabitDef {
  kind: "check" | "count";
  target_value: number | null;
  frequency: "daily" | "weekly";
  weekdays: number[];
  times_per_week: number | null;
  start_date: string;
  end_date: string | null;
}
export type LogMap = Map<string, number>; // log_date → value

const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number) => new Date(toMs(iso) + n * DAY).toISOString().slice(0, 10);
export const weekdayOf = (iso: string) => (new Date(toMs(iso)).getUTCDay() + 6) % 7;
export const weekStart = (iso: string) => addDays(iso, -weekdayOf(iso));

export function isActiveOn(h: HabitDef, date: string) {
  return date >= h.start_date && (!h.end_date || date <= h.end_date);
}

/** Tägliche Gewohnheit an diesem Tag vorgesehen? Wöchentliche sind an jedem aktiven Tag möglich. */
export function isDueOn(h: HabitDef, date: string) {
  if (!isActiveOn(h, date)) return false;
  if (h.frequency === "weekly") return true;
  return h.weekdays.length === 0 || h.weekdays.includes(weekdayOf(date));
}

export function isDone(h: HabitDef, value: number | undefined) {
  if (value === undefined) return false;
  return h.kind === "check" ? value > 0 : value >= (h.target_value ?? 0);
}

/** Fortschritt der Woche: erledigt / Soll (Soll täglich = Anzahl vorgesehener Tage). */
export function weekProgress(h: HabitDef, logs: LogMap, anyDayInWeek: string) {
  const start = weekStart(anyDayInWeek);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const done = days.filter((d) => isDueOn(h, d) && isDone(h, logs.get(d))).length;
  const target = h.frequency === "weekly" ? h.times_per_week ?? 1 : days.filter((d) => isDueOn(h, d)).length;
  return { done, target, days };
}

/**
 * Optionale Serie (nur wenn vom Coach aktiviert): aufeinanderfolgende erfüllte Termine bis heute.
 * Ein noch offener heutiger Termin unterbricht die Serie nicht.
 * Wöchentlich: aufeinanderfolgende Wochen mit erreichtem Wochenziel.
 */
export function streak(h: HabitDef, logs: LogMap, today: string, jokers?: ReadonlySet<string>): number {
  let n = 0;
  const joker = (d: string) => jokers?.has(d) ?? false;
  const weekJoker = (w: string) => !!jokers && Array.from({ length: 7 }, (_, i) => addDays(w, i)).some(joker);
  if (h.frequency === "weekly") {
    let w = weekStart(today);
    const cur = weekProgress(h, logs, w);
    if (cur.done >= cur.target) n++;
    w = addDays(w, -7);
    for (let i = 0; i < 260 && w >= weekStart(h.start_date); i++, w = addDays(w, -7)) {
      const p = weekProgress(h, logs, w);
      if (p.done < p.target && !weekJoker(w)) break;
      n++;
    }
    return n;
  }
  let d = today;
  if (isDueOn(h, d) && !isDone(h, logs.get(d))) d = addDays(d, -1);
  for (let i = 0; i < 2000 && d >= h.start_date; i++, d = addDays(d, -1)) {
    if (!isDueOn(h, d)) continue;
    if (!isDone(h, logs.get(d)) && !joker(d)) break;
    n++;
  }
  return n;
}

/** Verpasster vorgesehener Tag in den letzten `days` Tagen (ohne heute), der die Serie reißen würde – Kandidat für einen Joker. */
export function jokerCandidate(h: HabitDef, logs: LogMap, today: string, jokers: ReadonlySet<string>, days = 3): string | null {
  if (h.frequency !== "daily") return null;
  for (let i = 1; i <= days; i++) {
    const d = addDays(today, -i);
    if (d < h.start_date) break;
    if (isDueOn(h, d) && !isDone(h, logs.get(d)) && !jokers.has(d)) return d;
  }
  return null;
}

/** Monatsgrenze für Serien-Joker. */
export const JOKERS_PER_MONTH = 2;

/** Erfüllungsquote im Zeitraum (nur vorgesehene Tage bis einschließlich `to`). */
export function completionRate(h: HabitDef, logs: LogMap, from: string, to: string): number | null {
  let due = 0;
  let done = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (h.frequency === "daily" && isDueOn(h, d)) { due++; if (isDone(h, logs.get(d))) done++; }
  }
  if (h.frequency === "weekly") {
    for (let w = weekStart(from); w <= to; w = addDays(w, 7)) {
      if (!isActiveOn(h, addDays(w, 6)) && !isActiveOn(h, w)) continue;
      const p = weekProgress(h, logs, w);
      due += p.target;
      done += Math.min(p.done, p.target);
    }
  }
  return due ? Math.round((done / due) * 100) : null;
}

/** Durchschnittsgeschwindigkeit in km/h (nur aus erfassten Werten, keine Schätzung). */
export function avgSpeedKmh(distanceKm: number | null, durationMin: number | null): number | null {
  if (!distanceKm || !durationMin) return null;
  return Math.round((distanceKm / (durationMin / 60)) * 10) / 10;
}

export const ACTIVITY_TYPES = ["running", "cycling", "elliptical", "treadmill", "stairmaster", "walking", "rowing", "swimming", "other"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/**
 * Erholungsampel (reine Funktionen, getestet). Keine Diagnose: Die Ampel vergleicht die Werte des Tages mit dem
 * eigenen Durchschnitt (Median der letzten 28 Tage) und steuert nur, wie hart heute trainiert wird.
 *
 * Signale je Wert: 0 = gut, 1 = etwas schwächer, 2 = deutlich schwächer.
 * - HRV: Verhältnis zum eigenen Median (≥ 93 % gut, ≥ 85 % etwas schwächer, darunter deutlich)
 * - Ruhepuls: Abstand zum eigenen Median (≤ +3 gut, ≤ +7 etwas, darüber deutlich)
 * - Schlaf: feste Grenzen (≥ 7 h gut, ≥ 6 h etwas, darunter deutlich)
 * - Tagesform (1–5, optional): Energie oder Schlafgefühl ≤ 2 zählt als „etwas schwächer“
 * Ampel: rot ab 4 Punkten oder bei einem deutlichen Signal und mindestens 3 Punkten; gelb ab 2 Punkten oder
 * bei einem deutlichen Signal; sonst grün. Ohne Werte für heute: keine Ampel.
 */
export const BASELINE_DAYS = 28;
/** Ab so vielen Tagen mit Werten gilt der eigene Durchschnitt (vorher nur Schlaf und Tagesform). */
export const MIN_BASELINE = 4;
export const SLEEP_GOOD = 420;
export const SLEEP_OK = 360;

export type Light = "green" | "yellow" | "red";
export type Metric = "hrv" | "rhr" | "sleep" | "feel";

export interface RecoveryLog { log_date: string; sleep_minutes: number | null; resting_hr: number | null; hrv_ms: number | null }
export interface Feel { energy: number | null; sleep: number | null }
export interface Signal { metric: Metric; level: 0 | 1 | 2; value: number | null; baseline: number | null }
export interface Baseline { hrv: number | null; rhr: number | null; sleep: number | null; days: number }
export interface RecoveryResult {
  light: Light | null;
  points: number;
  signals: Signal[];
  baseline: Baseline;
  /** Weniger als MIN_BASELINE Tage mit HRV/Ruhepuls: Vergleich noch nicht möglich. */
  learning: boolean;
}

/** Trainingsanpassung je Ampel: Gewichte in Prozent leichter, Arbeitssätze weniger (mindestens 1 bleibt). */
export interface Adjustment { pct: number; dropSets: number }
export const ADJUST: Record<Light, Adjustment> = {
  green: { pct: 0, dropSets: 0 },
  yellow: { pct: 10, dropSets: 0 },
  red: { pct: 20, dropSets: 1 },
};
/** Zulässige Werte für `?leichter=` beim Trainingsstart (Zyklus 10 %, Erholung gelb 10 %, rot 20 %). */
export const LIGHTER_STEPS = [10, 20] as const;

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Eigener Durchschnitt aus den Tagen vor `date` (höchstens BASELINE_DAYS zurück). */
export function baselineFor(history: RecoveryLog[], date: string): Baseline {
  const from = addDays(date, -BASELINE_DAYS);
  const prior = history.filter((r) => r.log_date < date && r.log_date >= from);
  const pick = (k: "hrv_ms" | "resting_hr" | "sleep_minutes") => prior.map((r) => r[k]).filter((v): v is number => typeof v === "number");
  const hrv = pick("hrv_ms"), rhr = pick("resting_hr"), sleep = pick("sleep_minutes");
  return {
    hrv: hrv.length >= MIN_BASELINE ? median(hrv) : null,
    rhr: rhr.length >= MIN_BASELINE ? median(rhr) : null,
    sleep: sleep.length >= MIN_BASELINE ? median(sleep) : null,
    days: new Set(prior.map((r) => r.log_date)).size,
  };
}

export function hrvLevel(value: number, base: number): 0 | 1 | 2 {
  const ratio = value / base;
  return ratio >= 0.93 ? 0 : ratio >= 0.85 ? 1 : 2;
}
export function rhrLevel(value: number, base: number): 0 | 1 | 2 {
  const diff = value - base;
  return diff <= 3 ? 0 : diff <= 7 ? 1 : 2;
}
export function sleepLevel(minutes: number): 0 | 1 | 2 {
  return minutes >= SLEEP_GOOD ? 0 : minutes >= SLEEP_OK ? 1 : 2;
}

export function lightFor(signals: Signal[]): Light {
  const points = signals.reduce((s, x) => s + x.level, 0);
  const strong = signals.some((x) => x.level === 2);
  if (points >= 4 || (strong && points >= 3)) return "red";
  if (points >= 2 || strong) return "yellow";
  return "green";
}

/** Ampel für einen Tag aus dem Eintrag des Tages, dem Verlauf davor und optional der Tagesform. */
export function recoveryFor(today: RecoveryLog | null, history: RecoveryLog[], date: string, feel?: Feel | null): RecoveryResult {
  const baseline = baselineFor(history, date);
  const learning = baseline.hrv === null && baseline.rhr === null;
  const signals: Signal[] = [];
  if (today?.hrv_ms != null && baseline.hrv) signals.push({ metric: "hrv", level: hrvLevel(today.hrv_ms, baseline.hrv), value: today.hrv_ms, baseline: baseline.hrv });
  if (today?.resting_hr != null && baseline.rhr) signals.push({ metric: "rhr", level: rhrLevel(today.resting_hr, baseline.rhr), value: today.resting_hr, baseline: baseline.rhr });
  if (today?.sleep_minutes != null) signals.push({ metric: "sleep", level: sleepLevel(today.sleep_minutes), value: today.sleep_minutes, baseline: baseline.sleep });
  const low = [feel?.energy, feel?.sleep].filter((v): v is number => typeof v === "number").some((v) => v <= 2);
  if (low) signals.push({ metric: "feel", level: 1, value: null, baseline: null });
  const hasData = !!today && (today.hrv_ms != null || today.resting_hr != null || today.sleep_minutes != null);
  const points = signals.reduce((s, x) => s + x.level, 0);
  return { light: hasData ? lightFor(signals) : null, points, signals, baseline, learning };
}

/** Ampeln der letzten `days` Tage bis `date` (ältester zuerst), für Verlauf und Coach-Ansicht. */
export function recoveryHistory(logs: RecoveryLog[], date: string, days: number): { date: string; light: Light | null }[] {
  const byDay = new Map(logs.map((r) => [r.log_date, r]));
  return Array.from({ length: days }, (_, i) => {
    const d = addDays(date, i - days + 1);
    return { date: d, light: recoveryFor(byDay.get(d) ?? null, logs, d).light };
  });
}

/** Sätze im Tracker: an roten Tagen `dropSets` Arbeitssätze weniger, mindestens einer bleibt. */
export function adjustedSets(sets: number, dropSets: number): number {
  if (!dropSets || sets <= 1) return sets;
  return Math.max(1, sets - dropSets);
}

/** Schlaf als „7:20 h“ (Minuten → Stunden:Minuten). */
export function formatSleep(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(Math.round(minutes % 60)).padStart(2, "0")} h`;
}

/**
 * Werte vom Apple-Kurzbefehl sind uneinheitlich: Zahl, Text mit Einheit („52 ms“, „7,5“), Listen (eine Zeile je
 * Messung) oder Dauer („7 hr 20 min“, „7:20“). Liefert eine Zahl bzw. eine Liste von Zahlen.
 */
export function parseNumbers(input: unknown): number[] {
  if (typeof input === "number") return Number.isFinite(input) ? [input] : [];
  if (Array.isArray(input)) return input.flatMap((x) => parseNumbers(x)).slice(0, 500);
  if (typeof input !== "string") return [];
  return input.slice(0, 20_000).split(/[\n;|]+/).flatMap((part) => {
    const m = part.trim().replace(/(\d),(\d)/g, "$1.$2").match(/-?\d+(?:\.\d+)?/);
    return m ? [Number(m[0])] : [];
  }).slice(0, 500);
}

/**
 * Schlafdauer in Minuten. Text mit Einheit („7 hr 20 min“, „7h 20m“, „7:20“, „7 Std. 20 Min.“) wird direkt gelesen;
 * reine Zahlen werden addiert und an der Summe erkannt: bis 24 = Stunden, bis 1440 = Minuten, sonst Sekunden.
 * Listen (eine Zeile oder ein Eintrag je Schlafphase) werden aufsummiert.
 */
export function parseDurationMinutes(input: unknown): number | null {
  const items: unknown[] = Array.isArray(input) ? input.slice(0, 500)
    : typeof input === "string" ? input.slice(0, 20_000).split(/[\n;|]+/) : [input];
  let withUnit = 0, raw = 0, seen = false;
  for (const v of items) {
    if (typeof v === "string") {
      const s = v.trim().toLowerCase().replace(/(\d),(\d)/g, "$1.$2");
      if (!s) continue;
      const hm = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
      if (hm) { withUnit += Number(hm[1]) * 60 + Number(hm[2]); seen = true; continue; }
      const h = s.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|std|stunde|stunden|sa|saat)\b/);
      const m = s.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes|minuten|dk|dakika)\b/);
      const sec = s.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds|sek|sekunden|sn|saniye)\b/);
      if (h || m || sec) {
        withUnit += (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0) + (sec ? Number(sec[1]) / 60 : 0);
        seen = true; continue;
      }
    }
    const n = parseNumbers(v);
    if (n.length) { raw += n.reduce((a, b) => a + b, 0); seen = true; }
  }
  if (!seen) return null;
  const fromRaw = raw <= 0 ? 0 : raw <= 24 ? raw * 60 : raw <= 1440 ? raw : raw / 60;
  return Math.round(withUnit + fromRaw);
}

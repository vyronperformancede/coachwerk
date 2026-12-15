import { RACE_DISTANCES, riegel, type RaceKey } from "./pace";

/**
 * Laufplan-Vorlagen für 5 km, 10 km, Halbmarathon und Marathon in zwei Stufen.
 * Der Plan wird aus Vorlage, Wettkampftag und gewählten Trainingstagen berechnet (nicht gespeichert):
 * Aufbauphase mit Entlastungswoche jede 4. Woche, danach Tapering und Wettkampf am Wettkampftag.
 * Wochentage: 1 = Montag … 7 = Sonntag (ISO).
 */

export type Level = "beginner" | "advanced";
export const LEVELS: Level[] = ["beginner", "advanced"];
export type SessionKind = "easy" | "long" | "tempo" | "interval" | "recovery" | "race";
export const RUN_KINDS = ["easy", "long", "tempo", "interval", "recovery", "race", "other"] as const;
export type RunKind = (typeof RUN_KINDS)[number];

interface Template {
  weeks: number;
  taper: number;
  long: Record<Level, [number, number]>;
  tempo: Record<Level, [number, number]>;
  /** Intervall-Bausteine: Wiederholungsstrecke in m, Anzahl von–bis */
  reps: { m: number; n: [number, number] }[];
}

export const TEMPLATES: Record<RaceKey, Template> = {
  "5k": {
    weeks: 8, taper: 1,
    long: { beginner: [4, 8], advanced: [6, 11] },
    tempo: { beginner: [1.5, 3], advanced: [2, 5] },
    reps: [{ m: 400, n: [5, 10] }, { m: 800, n: [3, 6] }, { m: 1000, n: [3, 5] }, { m: 200, n: [8, 12] }],
  },
  "10k": {
    weeks: 10, taper: 1,
    long: { beginner: [6, 13], advanced: [8, 16] },
    tempo: { beginner: [2, 5], advanced: [3, 7] },
    reps: [{ m: 400, n: [6, 12] }, { m: 800, n: [4, 7] }, { m: 1000, n: [4, 6] }, { m: 1600, n: [3, 4] }],
  },
  half: {
    weeks: 12, taper: 2,
    long: { beginner: [10, 19], advanced: [12, 22] },
    tempo: { beginner: [3, 8], advanced: [5, 11] },
    reps: [{ m: 800, n: [5, 8] }, { m: 1000, n: [4, 6] }, { m: 1600, n: [3, 5] }, { m: 2000, n: [3, 4] }],
  },
  marathon: {
    weeks: 16, taper: 3,
    long: { beginner: [14, 32], advanced: [18, 34] },
    tempo: { beginner: [5, 13], advanced: [8, 16] },
    reps: [{ m: 1000, n: [4, 8] }, { m: 1600, n: [3, 5] }, { m: 2000, n: [3, 4] }, { m: 3000, n: [2, 3] }],
  },
};

export interface PlanInput { race: RaceKey; level: Level; raceDate: string; days: number[]; longDay: number }

export interface PlanSession {
  /** "<Woche>-<Index>" – stabil für die Verknüpfung erledigter Läufe */
  key: string;
  week: number;
  date: string;
  kind: SessionKind;
  /** Gesamtstrecke inkl. Ein-/Auslaufen (km) */
  distanceKm: number;
  /** Intervall: Anzahl, Strecke, Trabpause in m */
  reps?: number; repM?: number; recoveryM?: number;
  /** Tempolauf: Kernstrecke in km */
  tempoKm?: number;
}

const WARMUP_KM = 2;
const COOLDOWN_KM = 1.5;
const r05 = (v: number) => Math.round(v * 2) / 2;
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/** ISO-Datum + Tage (UTC-Rechnung, keine Zeitzonen-Effekte). */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
/** ISO-Wochentag 1–7 */
export function isoWeekday(iso: string): number {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}
export const mondayOf = (iso: string) => addDays(iso, 1 - isoWeekday(iso));

export function planStart(race: RaceKey, raceDate: string): string {
  return addDays(mondayOf(raceDate), -7 * (TEMPLATES[race].weeks - 1));
}

/** Rollen der Nicht-Langlauf-Tage je nach Anzahl Trainingstage (3–5). */
function weekRoles(count: number, week: number): SessionKind[] {
  if (count <= 3) return [week % 2 === 1 ? "interval" : "tempo", "easy"];
  if (count === 4) return ["interval", "easy", "tempo"];
  return ["interval", "easy", "tempo", "recovery"];
}

export function generatePlan(input: PlanInput): PlanSession[] {
  const tpl = TEMPLATES[input.race];
  const days = [...new Set(input.days)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
  const longDay = days.includes(input.longDay) ? input.longDay : days[days.length - 1];
  const others = days.filter((d) => d !== longDay);
  const start = planStart(input.race, input.raceDate);
  const build = tpl.weeks - tpl.taper;
  const [l0, lp] = tpl.long[input.level];
  const [t0, tp] = tpl.tempo[input.level];
  const out: PlanSession[] = [];

  for (let w = 1; w <= tpl.weeks; w++) {
    const monday = addDays(start, (w - 1) * 7);
    const f = build > 1 ? Math.min(1, (w - 1) / (build - 1)) : 1;
    const taperStep = w - build; // 1, 2, 3 in der Taper-Phase
    const cutback = w < build && w % 4 === 0;
    const isRaceWeek = w === tpl.weeks;
    let longKm = r05(lerp(l0, lp, f) * (cutback ? 0.8 : 1));
    if (taperStep > 0) longKm = r05(lp * ([0.75, 0.6, 0.45][taperStep - 1] ?? 0.45));
    const easyKm = Math.min(14, Math.max(3, r05(longKm * 0.5)));
    const levelLow = input.level === "beginner" ? 0 : 0.35;
    const repSpec = tpl.reps[(w - 1) % tpl.reps.length];
    const repF = taperStep > 0 ? 0 : Math.min(1, levelLow + f * (1 - levelLow)) * (cutback ? 0.7 : 1);
    const reps = Math.round(lerp(repSpec.n[0], repSpec.n[1], repF));
    const recoveryM = Math.min(400, Math.max(200, Math.round(repSpec.m / 2 / 100) * 100));
    let tempoKm = r05(lerp(t0, tp, f) * (cutback ? 0.75 : 1));
    if (taperStep > 0) tempoKm = r05(tp * 0.6);

    const roles = weekRoles(days.length, w);
    const sessions: { day: number; kind: SessionKind }[] = others.map((day, i) => ({ day, kind: roles[i] ?? "easy" }));
    sessions.push({ day: longDay, kind: "long" });
    sessions.sort((a, b) => a.day - b.day);

    sessions.forEach((s, idx) => {
      const date = addDays(monday, s.day - 1);
      let kind = s.kind;
      if (isRaceWeek) {
        // Wettkampfwoche: nur kurze lockere Läufe vor dem Wettkampf, danach nichts mehr
        if (date >= input.raceDate) return;
        kind = "easy";
      }
      const base = { key: `${w}-${idx}`, week: w, date };
      if (kind === "long") out.push({ ...base, kind, distanceKm: longKm });
      else if (kind === "easy") out.push({ ...base, kind, distanceKm: isRaceWeek ? Math.max(3, r05(easyKm * 0.6)) : easyKm });
      else if (kind === "recovery") out.push({ ...base, kind, distanceKm: Math.max(3, r05(easyKm * 0.7)) });
      else if (kind === "tempo") out.push({ ...base, kind, tempoKm, distanceKm: r05(WARMUP_KM + tempoKm + COOLDOWN_KM) });
      else if (kind === "interval") {
        out.push({ ...base, kind, reps, repM: repSpec.m, recoveryM, distanceKm: r05(WARMUP_KM + COOLDOWN_KM + (reps * (repSpec.m + recoveryM)) / 1000) });
      }
    });
    if (isRaceWeek) {
      out.push({ key: `${w}-9`, week: w, date: input.raceDate, kind: "race", distanceKm: Math.round(RACE_DISTANCES[input.race] / 100) / 10 });
    }
  }
  return out.sort((a, b) => (a.date === b.date ? a.key.localeCompare(b.key) : a.date.localeCompare(b.date)));
}

export const weekKm = (sessions: readonly PlanSession[], week: number) =>
  Math.round(sessions.filter((s) => s.week === week).reduce((sum, s) => sum + s.distanceKm, 0) * 10) / 10;

export interface PaceRange { min: number; max: number }
export type PaceTargets = Record<SessionKind, PaceRange>;

/**
 * Zieltempos (Sekunden je km) aus der Zielzeit für die Wettkampfstrecke, abgeleitet über äquivalente Zeiten (Riegel):
 * Intervalle ≈ 5-km-Tempo, Tempolauf ≈ Schwellentempo (15-km-Tempo; im Halbmarathon-/Marathon-Plan das Renntempo),
 * lockere und lange Läufe deutlich langsamer als Marathontempo.
 */
export function paceTargets(race: RaceKey, goalTimeS: number): PaceTargets {
  const D = RACE_DISTANCES[race];
  const paceAt = (m: number) => riegel(goalTimeS, D, m) / (m / 1000);
  const racePace = goalTimeS / (D / 1000);
  const mp = paceAt(RACE_DISTANCES.marathon);
  const r = (p: number, a: number, b: number): PaceRange => ({ min: Math.round(p * a), max: Math.round(p * b) });
  const tempo = race === "half" || race === "marathon" ? racePace : paceAt(15000);
  return {
    interval: r(paceAt(5000), 0.98, 1.02),
    tempo: r(tempo, 0.98, 1.02),
    easy: r(mp, 1.1, 1.22),
    long: r(mp, 1.08, 1.2),
    recovery: r(mp, 1.22, 1.32),
    race: r(racePace, 1, 1),
  };
}

export interface SessionStatus { done: boolean; missed: boolean; today: boolean; activityId: string | null }

export function sessionStatuses(sessions: readonly PlanSession[], linked: ReadonlyMap<string, string>, today: string): Map<string, SessionStatus> {
  const out = new Map<string, SessionStatus>();
  for (const s of sessions) {
    const activityId = linked.get(s.key) ?? null;
    out.set(s.key, { done: !!activityId, missed: !activityId && s.date < today, today: s.date === today, activityId });
  }
  return out;
}

/** Offene Einheiten rund um ein Datum (±3 Tage), nächstgelegene zuerst – Vorschlag beim Eintragen eines Laufs. */
export function sessionsNear(sessions: readonly PlanSession[], done: ReadonlySet<string>, date: string, window = 3): PlanSession[] {
  const t = Date.parse(`${date}T00:00:00Z`);
  const diff = (s: PlanSession) => Math.abs(Date.parse(`${s.date}T00:00:00Z`) - t) / 86400000;
  return sessions.filter((s) => !done.has(s.key) && diff(s) <= window).sort((a, b) => diff(a) - diff(b));
}

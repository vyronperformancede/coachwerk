/**
 * Zirkeltraining (klassischer Zirkel, AMRAP, EMOM) – reine Berechnung ohne React.
 *
 * Ablauf eines Zirkels = Folge von Schritten (Übung oder Pause). Zeit läuft über „aktive Sekunden“
 * (Pausen abgezogen), damit der Ablauf auch nach Bildschirmsperre oder Neuladen stimmt:
 * Gespeichert wird nur der zuletzt manuell erreichte Schritt (Anker) samt Startzeit; zeitgesteuerte
 * Schritte (Pausen, Übungen mit Zeitvorgabe) werden daraus fortgeschrieben.
 */
import { z } from "zod";

export const CIRCUIT_MODES = ["circuit", "amrap", "emom"] as const;
export type CircuitMode = (typeof CIRCUIT_MODES)[number];

export const circuitConfigSchema = z.object({
  key: z.string().regex(/^[A-Z0-9]{1,2}$/),
  mode: z.enum(CIRCUIT_MODES),
  rounds: z.number().int().min(1).max(20),
  rest_exercise_s: z.number().int().min(0).max(600),
  rest_round_s: z.number().int().min(0).max(1800),
  time_cap_s: z.number().int().min(60).max(7200).nullable(),
  interval_s: z.number().int().min(10).max(600).nullable(),
}).refine((c) => c.mode !== "amrap" || c.time_cap_s != null, { path: ["time_cap_s"] })
  .refine((c) => c.mode !== "emom" || c.interval_s != null, { path: ["interval_s"] });
export type CircuitConfig = z.infer<typeof circuitConfigSchema>;

export const circuitListSchema = z.array(circuitConfigSchema).max(8)
  .refine((l) => new Set(l.map((c) => c.key)).size === l.length);

export const circuitResultSchema = z.object({
  key: z.string().regex(/^[A-Z0-9]{1,2}$/),
  mode: z.enum(CIRCUIT_MODES),
  rounds_completed: z.number().int().min(0).max(500),
  extra_exercises: z.number().int().min(0).max(50),
  total_seconds: z.number().int().min(0).max(86400),
  round_seconds: z.array(z.number().int().min(0).max(86400)).max(100),
});
export type CircuitResult = z.infer<typeof circuitResultSchema>;

export const DEFAULT_CIRCUIT: Record<CircuitMode, Omit<CircuitConfig, "key">> = {
  circuit: { mode: "circuit", rounds: 3, rest_exercise_s: 15, rest_round_s: 90, time_cap_s: null, interval_s: null },
  amrap: { mode: "amrap", rounds: 1, rest_exercise_s: 0, rest_round_s: 0, time_cap_s: 12 * 60, interval_s: null },
  emom: { mode: "emom", rounds: 5, rest_exercise_s: 0, rest_round_s: 0, time_cap_s: null, interval_s: 60 },
};

const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.min(max, Math.max(min, n));
};

/** Eingaben (Formular, Vorlage, alter Offline-Stand) auf gültige Werte bringen. */
export function normalizeCircuit(c: Partial<CircuitConfig> & { key: string; mode: CircuitMode }): CircuitConfig {
  const d = DEFAULT_CIRCUIT[c.mode] ?? DEFAULT_CIRCUIT.circuit;
  return {
    key: c.key.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 2) || "A",
    mode: d.mode,
    rounds: clamp(c.rounds, 1, 20, d.rounds),
    rest_exercise_s: clamp(c.rest_exercise_s, 0, 600, d.rest_exercise_s),
    rest_round_s: clamp(c.rest_round_s, 0, 1800, d.rest_round_s),
    time_cap_s: d.mode === "amrap" ? clamp(c.time_cap_s, 60, 7200, d.time_cap_s ?? 720) : null,
    interval_s: d.mode === "emom" ? clamp(c.interval_s, 10, 600, d.interval_s ?? 60) : null,
  };
}

/** Nächster freier Gruppen-Buchstabe (A–Z), der weder als Zirkel noch als Supersatz vergeben ist. */
export function nextCircuitKey(used: Iterable<string>): string {
  const taken = new Set([...used].map((k) => k.toUpperCase()));
  for (let i = 0; i < 26; i++) {
    const k = String.fromCharCode(65 + i);
    if (!taken.has(k)) return k;
  }
  for (let i = 1; i < 100; i++) if (!taken.has(`Z${i}`.slice(0, 2))) return `Z${i}`.slice(0, 2);
  return "Z";
}

/** Geplante Gesamtdauer in Sekunden (null = hängt vom Tempo ab, z. B. Wiederholungs-Übungen im Zirkel). */
export function plannedSeconds(c: CircuitConfig, workSeconds: (number | null)[]): number | null {
  const n = workSeconds.length;
  if (!n) return 0;
  if (c.mode === "amrap") return c.time_cap_s ?? 0;
  if (c.mode === "emom") return (c.interval_s ?? 60) * n * c.rounds;
  if (workSeconds.some((s) => s == null)) return null;
  const work = workSeconds.reduce<number>((a, s) => a + (s ?? 0), 0);
  return c.rounds * (work + (n - 1) * c.rest_exercise_s) + (c.rounds - 1) * c.rest_round_s;
}

// ---------------------------------------------------------------------------
// Ablauf
// ---------------------------------------------------------------------------

export type StepPhase = "work" | "rest_exercise" | "rest_round";
export interface Step { round: number; ex: number; phase: StepPhase }

export interface CircuitRun {
  /** Startzeitpunkt (ms, Date.now) */
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
  /** Zuletzt festgehaltener Schritt und sein Beginn in aktiven Sekunden */
  anchor: Step;
  anchorAt: number;
  /** Ende jeder abgeschlossenen Runde in aktiven Sekunden (Rundenzeiten) */
  roundEnds: number[];
  /** Abgeschlossen (aktive Sekunden bei Ende) */
  finishedAt: number | null;
}

export const activeSecondsOf = (run: Pick<CircuitRun, "startedAt" | "pausedAt" | "pausedMs">, now: number) =>
  Math.max(0, ((run.pausedAt ?? now) - run.startedAt - run.pausedMs) / 1000);

export function startRun(now: number): CircuitRun {
  return { startedAt: now, pausedAt: null, pausedMs: 0, anchor: { round: 0, ex: 0, phase: "work" }, anchorAt: 0, roundEnds: [], finishedAt: null };
}

/** Dauer eines Schritts; null = wartet auf „Erledigt“. */
export function stepDuration(c: CircuitConfig, workSeconds: (number | null)[], s: Step): number | null {
  if (s.phase === "work") return workSeconds[s.ex] ?? null;
  return s.phase === "rest_exercise" ? c.rest_exercise_s : c.rest_round_s;
}

/** Schritt nach s; null = Zirkel fertig (nur klassischer Zirkel endet über die Runden). */
export function nextStep(c: CircuitConfig, n: number, s: Step): Step | null {
  if (s.phase === "rest_exercise") return { round: s.round, ex: s.ex + 1, phase: "work" };
  if (s.phase === "rest_round") return { round: s.round + 1, ex: 0, phase: "work" };
  if (s.ex < n - 1) return c.rest_exercise_s > 0 ? { round: s.round, ex: s.ex, phase: "rest_exercise" } : { round: s.round, ex: s.ex + 1, phase: "work" };
  if (c.mode === "circuit" && s.round >= c.rounds - 1) return null;
  return c.rest_round_s > 0 ? { round: s.round, ex: s.ex, phase: "rest_round" } : { round: s.round + 1, ex: 0, phase: "work" };
}

export interface WalkResult {
  step: Step | null;
  /** Beginn des aktuellen Schritts (aktive Sekunden) */
  at: number;
  /** Seit dem Anker abgeschlossene Übungsschritte (für Satz-Häkchen) mit Endzeit */
  completed: { round: number; ex: number; endAt: number }[];
  done: boolean;
}

/**
 * Vom Anker aus zeitgesteuerte Schritte fortschreiben, bis ein Schritt noch läuft oder auf „Erledigt“ wartet.
 * EMOM wird rein über die Uhr berechnet (siehe emomState).
 */
export function walk(c: CircuitConfig, workSeconds: (number | null)[], run: CircuitRun, elapsed: number): WalkResult {
  const n = workSeconds.length;
  const completed: WalkResult["completed"] = [];
  let step: Step | null = run.anchor;
  let at = run.anchorAt;
  const cap = c.mode === "amrap" ? (c.time_cap_s ?? 0) : Infinity;
  for (let guard = 0; step && guard < 2000; guard++) {
    const d = stepDuration(c, workSeconds, step);
    if (d == null || at + d > Math.min(elapsed, cap)) break;
    if (step.phase === "work") completed.push({ round: step.round, ex: step.ex, endAt: at + d });
    at += d;
    step = nextStep(c, n, step);
  }
  const done = run.finishedAt != null || step === null || elapsed >= cap;
  return { step: done ? null : step, at, completed, done };
}

/** Nach „Erledigt“ (oder Überspringen) zum nächsten Schritt springen. */
export function completeStep(c: CircuitConfig, n: number, run: CircuitRun, step: Step, elapsed: number): CircuitRun {
  const next = nextStep(c, n, step);
  const roundEnds = step.phase === "work" && step.ex === n - 1 ? [...run.roundEnds, Math.round(elapsed)] : run.roundEnds;
  if (!next) return { ...run, roundEnds, anchor: step, anchorAt: elapsed, finishedAt: Math.round(elapsed) };
  return { ...run, roundEnds, anchor: next, anchorAt: elapsed };
}

/** Durch Fortschreiben abgeschlossene Runden ergänzen (letzte Übung einer Runde lief über die Zeit ab). */
export function applyWalk(c: CircuitConfig, n: number, run: CircuitRun, w: WalkResult): CircuitRun {
  const roundEnds = [...run.roundEnds, ...w.completed.filter((x) => x.ex === n - 1).map((x) => Math.round(x.endAt))];
  if (w.done) {
    const end = c.mode === "amrap" ? (c.time_cap_s ?? w.at) : w.at;
    return { ...run, roundEnds, anchor: w.step ?? run.anchor, anchorAt: w.at, finishedAt: run.finishedAt ?? Math.round(end) };
  }
  return { ...run, roundEnds, anchor: w.step ?? run.anchor, anchorAt: w.at };
}

export interface EmomState { index: number; total: number; round: number; ex: number; remaining: number; done: boolean }

/** EMOM: Intervall i = Übung i mod n, Runde = i div n; jedes Intervall startet zur vollen Minute (bzw. Intervalllänge). */
export function emomState(c: CircuitConfig, n: number, elapsed: number): EmomState {
  const interval = c.interval_s ?? 60;
  const total = Math.max(1, n) * c.rounds;
  const index = Math.floor(elapsed / interval);
  if (index >= total) return { index: total, total, round: c.rounds - 1, ex: Math.max(0, n - 1), remaining: 0, done: true };
  return { index, total, round: Math.floor(index / Math.max(1, n)), ex: index % Math.max(1, n), remaining: Math.ceil((index + 1) * interval - elapsed - 1e-9), done: false };
}

/** Ergebnis für Verlauf und Coach-Ansicht. */
export function runResult(c: CircuitConfig, n: number, run: CircuitRun, elapsed: number): CircuitResult {
  const end = Math.round(run.finishedAt ?? elapsed);
  if (c.mode === "emom") {
    const interval = c.interval_s ?? 60;
    const st = emomState(c, n, end);
    const rounds = Math.min(c.rounds, Math.floor(st.index / Math.max(1, n)));
    return {
      key: c.key, mode: c.mode, rounds_completed: rounds, extra_exercises: Math.min(50, st.done ? 0 : st.ex),
      total_seconds: Math.min(86400, end), round_seconds: Array.from({ length: Math.min(100, rounds) }, () => interval * n),
    };
  }
  const ends = run.roundEnds.slice(0, 100);
  const round_seconds = ends.map((e, i) => Math.max(0, Math.min(86400, e - (i ? ends[i - 1] : 0))));
  // Übungen der angefangenen Runde (AMRAP: „5 Runden + 3 Übungen“)
  const a = run.anchor;
  const extra = a.round >= ends.length ? (a.phase === "work" ? a.ex : a.phase === "rest_exercise" ? a.ex + 1 : 0) : 0;
  return {
    key: c.key, mode: c.mode, rounds_completed: Math.min(500, ends.length),
    extra_exercises: Math.min(50, run.finishedAt != null && c.mode === "circuit" ? 0 : extra),
    total_seconds: Math.min(86400, c.mode === "amrap" ? Math.min(end, c.time_cap_s ?? end) : end), round_seconds,
  };
}

/** JSON aus der Datenbank (workout_days.circuits) sicher einlesen. */
export function parseCircuits(v: unknown): CircuitConfig[] {
  const r = circuitListSchema.safeParse(v);
  return r.success ? r.data : [];
}

/** JSON aus der Datenbank (workout_sessions.circuit_results) sicher einlesen. */
export function parseCircuitResults(v: unknown): CircuitResult[] {
  const r = z.array(circuitResultSchema).max(8).safeParse(v);
  return r.success ? r.data : [];
}

type T = (key: never, vars?: Record<string, string | number>) => string;
const fmt = (s: number) => {
  const m = Math.floor(s / 60), r = s % 60;
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}:${String(m % 60).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
};

/** Kurzbeschreibung eines Zirkels, z. B. „AMRAP 12 Min. · 4 Übungen“. */
export function circuitSummary(t: T, c: CircuitConfig, count: number): string {
  const tt = t as unknown as (k: string, v?: Record<string, string | number>) => string;
  if (c.mode === "amrap") return tt("circuit.summary.amrap", { minutes: Math.round((c.time_cap_s ?? 0) / 60), count });
  if (c.mode === "emom") return tt("circuit.summary.emom", { minutes: Math.round(((c.interval_s ?? 60) * Math.max(1, count) * c.rounds) / 60), seconds: c.interval_s ?? 60 });
  return tt("circuit.summary.circuit", { rounds: c.rounds, count });
}

/** Ergebnis als Satz, z. B. „5 Runden + 2 Übungen in 12:00“. */
export function resultText(t: T, r: CircuitResult, plannedRounds?: number): string {
  const tt = t as unknown as (k: string, v?: Record<string, string | number>) => string;
  const time = fmt(r.total_seconds);
  if (r.mode === "amrap") return tt("circuit.result.amrap", { rounds: r.rounds_completed, extra: r.extra_exercises, time });
  if (r.mode === "emom" && plannedRounds != null) return tt("circuit.result.emom", { rounds: r.rounds_completed, total: plannedRounds, time });
  return tt("circuit.result.circuit", { rounds: r.rounds_completed, time });
}

export const formatSeconds = fmt;

/** Überschrift: „Zirkel A“ bzw. „Zirkel A · AMRAP“ (Art nur nennen, wenn es kein klassischer Zirkel ist). */
export function circuitTitle(t: T, c: Pick<CircuitConfig, "key" | "mode">): string {
  const tt = t as unknown as (k: string, v?: Record<string, string | number>) => string;
  return c.mode === "circuit" ? tt("circuit.label", { key: c.key }) : `${tt("circuit.label", { key: c.key })} · ${tt(`circuit.modes.${c.mode}`)}`;
}

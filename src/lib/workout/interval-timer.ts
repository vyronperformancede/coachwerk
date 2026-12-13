/** Ablaufplan und Zustand des Intervall-Timers (EMOM, AMRAP, Tabata, eigene Intervalle) – reine Berechnung. */
export type TimerMode = "emom" | "amrap" | "tabata" | "custom";
export type Phase = "prepare" | "work" | "rest" | "done";

export interface TimerConfig {
  mode: TimerMode;
  /** Runden (EMOM, Tabata, Intervalle) */
  rounds: number;
  /** EMOM: Länge eines Intervalls in Sekunden */
  intervalSec: number;
  /** AMRAP: Gesamtdauer in Sekunden */
  durationSec: number;
  /** Tabata/Intervalle: Belastung und Pause in Sekunden */
  workSec: number;
  restSec: number;
  prepareSec: number;
}

export const DEFAULT_TIMER: Record<TimerMode, TimerConfig> = {
  emom: { mode: "emom", rounds: 10, intervalSec: 60, durationSec: 600, workSec: 20, restSec: 10, prepareSec: 10 },
  amrap: { mode: "amrap", rounds: 1, intervalSec: 60, durationSec: 12 * 60, workSec: 20, restSec: 10, prepareSec: 10 },
  tabata: { mode: "tabata", rounds: 8, intervalSec: 60, durationSec: 240, workSec: 20, restSec: 10, prepareSec: 10 },
  custom: { mode: "custom", rounds: 5, intervalSec: 60, durationSec: 600, workSec: 40, restSec: 20, prepareSec: 10 },
};

export interface Segment { phase: Exclude<Phase, "done">; start: number; duration: number; round: number }

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(v) ? v : min)));

/** Werte auf sinnvolle Grenzen begrenzen (Eingaben aus Formular oder localStorage). */
export function normalizeConfig(c: Partial<TimerConfig> & { mode: TimerMode }): TimerConfig {
  const d = DEFAULT_TIMER[c.mode] ?? DEFAULT_TIMER.tabata;
  return {
    mode: d.mode,
    rounds: clamp(c.rounds ?? d.rounds, 1, 99),
    intervalSec: clamp(c.intervalSec ?? d.intervalSec, 10, 600),
    durationSec: clamp(c.durationSec ?? d.durationSec, 30, 120 * 60),
    workSec: clamp(c.workSec ?? d.workSec, 5, 600),
    restSec: clamp(c.restSec ?? d.restSec, 0, 600),
    prepareSec: clamp(c.prepareSec ?? d.prepareSec, 0, 60),
  };
}

export function buildSchedule(c: TimerConfig): Segment[] {
  const out: Segment[] = [];
  let t = 0;
  const push = (phase: Segment["phase"], duration: number, round: number) => {
    if (duration <= 0) return;
    out.push({ phase, start: t, duration, round });
    t += duration;
  };
  push("prepare", c.prepareSec, 0);
  if (c.mode === "amrap") push("work", c.durationSec, 1);
  else if (c.mode === "emom") for (let r = 1; r <= c.rounds; r++) push("work", c.intervalSec, r);
  else for (let r = 1; r <= c.rounds; r++) {
    push("work", c.workSec, r);
    if (r < c.rounds) push("rest", c.restSec, r);
  }
  return out;
}

export const totalSeconds = (s: Segment[]) => (s.length ? s[s.length - 1].start + s[s.length - 1].duration : 0);

export interface TimerSnapshot { phase: Phase; round: number; remaining: number; segmentIndex: number; elapsed: number; progress: number }

/** Zustand zu einem Zeitpunkt (Sekunden seit Start, Pausen bereits abgezogen). */
export function snapshotAt(schedule: Segment[], elapsedSec: number): TimerSnapshot {
  const total = totalSeconds(schedule);
  if (elapsedSec >= total) {
    const last = schedule[schedule.length - 1];
    return { phase: "done", round: last?.round ?? 0, remaining: 0, segmentIndex: schedule.length, elapsed: total, progress: 1 };
  }
  const i = Math.max(0, schedule.findIndex((s) => elapsedSec < s.start + s.duration));
  const seg = schedule[i];
  return {
    phase: seg.phase, round: seg.round, remaining: Math.ceil(seg.start + seg.duration - elapsedSec - 1e-9),
    segmentIndex: i, elapsed: Math.max(0, elapsedSec), progress: total ? Math.max(0, elapsedSec) / total : 0,
  };
}

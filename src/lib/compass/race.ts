/**
 * Fitness-Rennen-Rechner: 8 × 1 km Laufen im Wechsel mit 8 Stationen (gängiges Format von Hallen-Fitnessrennen).
 * Aus einer Zielzeit werden Zwischenzeiten berechnet. Die Anteile sind Richtwerte aus typischen Rennverläufen
 * (Laufen ca. die Hälfte, Wechselzone ca. 7 %), keine Messung.
 */
export const STATIONS = [
  { key: "ski", distance: "1000 m", share: 0.06 },
  { key: "sledPush", distance: "50 m", share: 0.045 },
  { key: "sledPull", distance: "50 m", share: 0.055 },
  { key: "burpeeJump", distance: "80 m", share: 0.06 },
  { key: "row", distance: "1000 m", share: 0.06 },
  { key: "farmers", distance: "200 m", share: 0.028 },
  { key: "lunges", distance: "100 m", share: 0.055 },
  { key: "wallBalls", distance: "100", share: 0.067 },
] as const;
export type StationKey = (typeof STATIONS)[number]["key"];

export const RUN_SHARE = 0.5;
export const TRANSITION_SHARE = 1 - RUN_SHARE - STATIONS.reduce((a, s) => a + s.share, 0);

export interface RaceSplit { kind: "run" | "station"; index: number; key?: StationKey; seconds: number; cumulative: number }

/** Zwischenzeiten in Sekunden für eine Zielzeit in Minuten (40–180). */
export function racePlan(targetMinutes: number): { splits: RaceSplit[]; runPaceSecPerKm: number; transitionSeconds: number } {
  const total = Math.round(Math.min(180, Math.max(40, targetMinutes)) * 60);
  const run = Math.round((total * RUN_SHARE) / 8);
  const transition = Math.round(total * TRANSITION_SHARE);
  const splits: RaceSplit[] = [];
  let cum = 0;
  STATIONS.forEach((s, i) => {
    cum += run;
    splits.push({ kind: "run", index: i + 1, seconds: run, cumulative: cum });
    const sec = Math.round(total * s.share);
    cum += sec + Math.round(transition / 8);
    splits.push({ kind: "station", index: i + 1, key: s.key, seconds: sec, cumulative: cum });
  });
  return { splits, runPaceSecPerKm: run, transitionSeconds: transition };
}

export const mmss = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

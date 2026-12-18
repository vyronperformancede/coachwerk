/**
 * Geführte Mobility- und Dehn-Routinen (Inhalte, keine Videos). Texte unter mobility.steps.<key>.
 * Jede Routine besteht aus Schritten mit Dauer in Sekunden; einseitige Übungen werden je Seite gezählt.
 */
export const MOBILITY_STEPS = [
  "catCow", "worldsGreatest", "hipFlexor", "pigeon", "gluteBridge", "thoracicRotation", "wallSlides", "doorChest",
  "childPose", "hamstringFold", "calfWall", "ankleCircles", "neckTilt", "deadHang", "deepSquat", "shoulderCircles",
] as const;
export type MobilityStep = (typeof MOBILITY_STEPS)[number];

export interface Routine { key: string; steps: { step: MobilityStep; seconds: number; perSide?: boolean }[] }

export const ROUTINES: Routine[] = [
  { key: "desk", steps: [
    { step: "catCow", seconds: 45 }, { step: "hipFlexor", seconds: 40, perSide: true }, { step: "thoracicRotation", seconds: 40, perSide: true },
    { step: "doorChest", seconds: 40 }, { step: "neckTilt", seconds: 30, perSide: true }, { step: "gluteBridge", seconds: 45 },
  ] },
  { key: "hips", steps: [
    { step: "worldsGreatest", seconds: 40, perSide: true }, { step: "hipFlexor", seconds: 45, perSide: true }, { step: "pigeon", seconds: 45, perSide: true },
    { step: "deepSquat", seconds: 45 }, { step: "gluteBridge", seconds: 45 },
  ] },
  { key: "shoulders", steps: [
    { step: "shoulderCircles", seconds: 30 }, { step: "wallSlides", seconds: 45 }, { step: "doorChest", seconds: 40 },
    { step: "thoracicRotation", seconds: 40, perSide: true }, { step: "deadHang", seconds: 30 }, { step: "childPose", seconds: 45 },
  ] },
  { key: "morning", steps: [
    { step: "catCow", seconds: 40 }, { step: "worldsGreatest", seconds: 30, perSide: true }, { step: "deepSquat", seconds: 40 },
    { step: "shoulderCircles", seconds: 30 }, { step: "hamstringFold", seconds: 40 }, { step: "ankleCircles", seconds: 30 },
  ] },
  { key: "afterRun", steps: [
    { step: "calfWall", seconds: 40, perSide: true }, { step: "hamstringFold", seconds: 45 }, { step: "hipFlexor", seconds: 40, perSide: true },
    { step: "pigeon", seconds: 40, perSide: true }, { step: "childPose", seconds: 45 },
  ] },
];

/** Gesamtdauer einer Routine in Sekunden (einseitige Schritte doppelt). */
export const routineSeconds = (r: Routine) => r.steps.reduce((a, s) => a + s.seconds * (s.perSide ? 2 : 1), 0);

/** Ablauf als flache Liste (einseitige Schritte als links/rechts). */
export type TimelineStep = { step: MobilityStep; seconds: number; side: "left" | "right" | null };
export function routineTimeline(r: Routine): TimelineStep[] {
  return r.steps.flatMap((s): TimelineStep[] => (s.perSide
    ? [{ step: s.step, seconds: s.seconds, side: "left" }, { step: s.step, seconds: s.seconds, side: "right" }]
    : [{ step: s.step, seconds: s.seconds, side: null }]));
}

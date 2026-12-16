/**
 * Übungen des KI-Formchecks: Messgröße für das Zählen der Wiederholungen und Technik-Prüfungen.
 *
 * Die Messgrößen sind bewusst Höhenverhältnisse (z. B. Hüfte relativ zum Knie, bezogen auf die Oberschenkellänge)
 * statt reiner Gelenkwinkel im Bild: So funktionieren sie seitlich UND frontal zur Kamera.
 * Prüfungen, die nur aus einer Perspektive aussagekräftig sind, laufen nur dort.
 */
import {
  angle, detectView, dist, fromVertical, idx, LM, mid, nearSide, pt, visible,
  type Joint, type Pose, type Pt, type Side, type View, RollingRef,
} from "./pose";

export const MOVEMENT_IDS = ["squat", "pushup", "lunge", "press", "curl", "bridge"] as const;
export type MovementId = (typeof MOVEMENT_IDS)[number];

export const FAULT_IDS = [
  "depth", "lockout", "fullRange", "hipsUp", "kneesIn", "chestUp", "upright", "hipSag", "hipPike", "leanBack", "uneven",
  "elbowDrift", "swing", "tooFast",
] as const;
export type FaultId = (typeof FAULT_IDS)[number];

/** Laufende Referenzlängen je Sitzung (aus den größten gemessenen Längen – im Stand bzw. bei gestreckten Armen). */
export interface Refs { thigh: RollingRef; arm: RollingRef; forearm: RollingRef }
export const createRefs = (): Refs => ({ thigh: new RollingRef(), arm: new RollingRef(), forearm: new RollingRef() });

export interface FrameCtx {
  pose: Pose;
  aspect: number;
  view: View;
  side: Side;
  refs: Refs;
  p: (side: Side, joint: Joint) => Pt;
}

/** Messung eines Bildes: value = Messgröße fürs Zählen; null = Körper nicht passend im Bild bzw. nicht in Position. */
export interface FrameMeasure { value: number | null; status?: "notVisible" | "position" }

export interface FrameCheck {
  id: FaultId;
  /** Perspektive, in der die Prüfung aussagekräftig ist */
  view: "side" | "front" | "any";
  /** "bottom": nur nahe dem Umkehrpunkt (Fortschritt ≥ 0,7), "moving": während der ganzen Wiederholung */
  phase: "bottom" | "moving";
  fault: (c: FrameCtx) => boolean;
}

export interface RepFrame { t: number; progress: number; torsoTilt: number | null }

export interface RepCheck { id: FaultId; view: "side" | "front" | "any"; fault: (frames: RepFrame[], view: View) => boolean }

export interface Movement {
  id: MovementId;
  /** Empfohlene Kameraposition */
  camera: "side" | "front" | "sideOrFront";
  /** Messgröße in der Startposition (≥ bzw. ≤ je nach Richtung) */
  start: number;
  /** Messgröße am Umkehrpunkt für eine vollständige Wiederholung */
  target: number;
  /** Hinweis, wenn der Umkehrpunkt nicht erreicht wurde */
  partialFault: FaultId;
  measure: (c: FrameCtx) => FrameMeasure;
  checks: FrameCheck[];
  repChecks: RepCheck[];
  /** Bibliotheks-Slugs, bei denen der Formcheck im Training angeboten wird */
  slugs: readonly string[];
}

const LEG: Joint[] = ["hip", "knee", "ankle"];
const ARM: Joint[] = ["shoulder", "elbow", "wrist"];
const BOTH = ["left", "right"] as const;

const jointsVisible = (c: FrameCtx, sides: readonly Side[], joints: Joint[], min?: number) =>
  visible(c.pose, sides.flatMap((s) => joints.map((j) => idx(s, j))), min);

/** Seiten, die für die Messung genutzt werden: seitlich die kameranahe Seite, sonst beide. */
const sidesFor = (c: FrameCtx): readonly Side[] => (c.view === "side" ? [c.side] : BOTH);

/** Rumpfneigung gegenüber der Senkrechten (Hüftmitte → Schultermitte) */
export function torsoTilt(c: FrameCtx): number {
  const sh = c.view === "side" ? c.p(c.side, "shoulder") : mid(c.p("left", "shoulder"), c.p("right", "shoulder"));
  const hip = c.view === "side" ? c.p(c.side, "hip") : mid(c.p("left", "hip"), c.p("right", "hip"));
  return fromVertical(hip, sh);
}

/** Hüfthöhe relativ zum Knie, bezogen auf die Oberschenkellänge: 1 = Oberschenkel senkrecht, 0 = Hüfte auf Kniehöhe. */
function thighRatio(c: FrameCtx, side: Side): number | null {
  const ref = c.refs.thigh.value;
  if (!ref) return null;
  return (c.p(side, "knee").y - c.p(side, "hip").y) / ref;
}

function pushThigh(c: FrameCtx, sides: readonly Side[]) {
  for (const s of sides) c.refs.thigh.push(dist(c.p(s, "hip"), c.p(s, "knee")));
}
function pushArm(c: FrameCtx, sides: readonly Side[]) {
  for (const s of sides) {
    c.refs.arm.push(dist(c.p(s, "shoulder"), c.p(s, "wrist")));
    c.refs.forearm.push(dist(c.p(s, "elbow"), c.p(s, "wrist")));
  }
}

/** Abweichung der Hüfte von der Linie Schulter–Knöchel (positiv = durchhängend), bezogen auf die Körperlänge. */
export function hipLineDeviation(c: FrameCtx): number {
  const s = c.p(c.side, "shoulder"), h = c.p(c.side, "hip"), a = c.p(c.side, "ankle");
  const len = dist(s, a);
  if (len === 0) return 0;
  // Senkrechter Abstand mit Vorzeichen; Bild-y wächst nach unten → positiver Wert = Hüfte unterhalb der Linie
  const cross = ((a.x - s.x) * (h.y - s.y) - (a.y - s.y) * (h.x - s.x)) / len;
  return (a.x >= s.x ? cross : -cross) / len;
}

const squat: Movement = {
  id: "squat",
  camera: "sideOrFront",
  start: 0.8,
  // ≈ Oberschenkel 25° über der Waagerechten (Hüftgelenk liegt über der Hüftfalte) – etwa „parallel“
  target: 0.45,
  partialFault: "depth",
  measure(c) {
    const sides = sidesFor(c);
    if (!jointsVisible(c, sides, LEG)) return { value: null, status: "notVisible" };
    pushThigh(c, sides);
    const r = sides.map((s) => thighRatio(c, s)).filter((v): v is number => v !== null);
    return { value: r.length ? r.reduce((a, b) => a + b, 0) / r.length : null };
  },
  checks: [
    {
      id: "kneesIn", view: "front", phase: "bottom",
      fault: (c) => {
        const knees = Math.abs(c.p("left", "knee").x - c.p("right", "knee").x);
        const ankles = Math.abs(c.p("left", "ankle").x - c.p("right", "ankle").x);
        return ankles > 0 && knees / ankles < 0.85;
      },
    },
    { id: "chestUp", view: "side", phase: "bottom", fault: (c) => jointsVisible(c, [c.side], ["shoulder"]) && torsoTilt(c) > 55 },
  ],
  repChecks: [],
  slugs: ["back-squat", "bodyweight-squat", "box-squat", "front-squat", "goblet-squat", "pause-squat", "safety-bar-squat", "smith-squat", "jump-squat", "sumo-squat"],
};

const lunge: Movement = {
  id: "lunge",
  camera: "side",
  start: 0.8,
  target: 0.4,
  partialFault: "depth",
  measure(c) {
    // Beide Beine nötig (das vordere Bein beugt sich); seitlich ist das hintere Bein oft verdeckt → geringere Mindestsichtbarkeit
    if (!jointsVisible(c, BOTH, LEG, 0.3)) return { value: null, status: "notVisible" };
    pushThigh(c, BOTH);
    const r = BOTH.map((s) => thighRatio(c, s)).filter((v): v is number => v !== null);
    return { value: r.length ? Math.min(...r) : null };
  },
  checks: [{ id: "upright", view: "side", phase: "moving", fault: (c) => jointsVisible(c, [c.side], ["shoulder"]) && torsoTilt(c) > 28 }],
  repChecks: [],
  slugs: ["reverse-lunge", "walking-lunge", "split-squat", "bulgarian-split-squat", "curtsy-lunge"],
};

const pushup: Movement = {
  id: "pushup",
  camera: "side",
  start: 0.75,
  target: 0.45,
  partialFault: "depth",
  measure(c) {
    const sides = sidesFor(c);
    if (!jointsVisible(c, sides, ["shoulder", "wrist", "hip"])) return { value: null, status: "notVisible" };
    // Nur in Liegestütz-Position zählen (Rumpf eher waagerecht), sonst würden hängende Arme im Stand als Wiederholung gelten
    const tilt = fromVertical(mid(c.p("left", "hip"), c.p("right", "hip")), mid(c.p("left", "shoulder"), c.p("right", "shoulder")));
    if (tilt < 50) return { value: null, status: "position" };
    pushArm(c, sides);
    const ref = c.refs.arm.value;
    if (!ref) return { value: null };
    const r = sides.map((s) => (c.p(s, "wrist").y - c.p(s, "shoulder").y) / ref);
    return { value: r.reduce((a, b) => a + b, 0) / r.length };
  },
  checks: [
    { id: "hipSag", view: "side", phase: "moving", fault: (c) => jointsVisible(c, [c.side], ["ankle"]) && hipLineDeviation(c) > 0.07 },
    { id: "hipPike", view: "side", phase: "moving", fault: (c) => jointsVisible(c, [c.side], ["ankle"]) && hipLineDeviation(c) < -0.12 },
  ],
  repChecks: [],
  slugs: ["push-up", "close-grip-push-up", "diamond-push-up", "decline-push-up", "incline-push-up"],
};

const press: Movement = {
  id: "press",
  camera: "sideOrFront",
  start: 0.4,
  target: 0.85,
  partialFault: "lockout",
  measure(c) {
    const sides = sidesFor(c);
    if (!jointsVisible(c, sides, ARM)) return { value: null, status: "notVisible" };
    pushArm(c, sides);
    const ref = c.refs.arm.value;
    if (!ref) return { value: null };
    // Höhere Hand zählt (funktioniert auch einarmig)
    return { value: Math.max(...sides.map((s) => (c.p(s, "shoulder").y - c.p(s, "wrist").y) / ref)) };
  },
  checks: [
    { id: "leanBack", view: "side", phase: "moving", fault: (c) => jointsVisible(c, [c.side], ["hip"]) && torsoTilt(c) > 18 },
    {
      id: "uneven", view: "front", phase: "bottom",
      fault: (c) => {
        const ref = c.refs.arm.value;
        return !!ref && Math.abs(c.p("left", "wrist").y - c.p("right", "wrist").y) / ref > 0.25;
      },
    },
  ],
  repChecks: [],
  slugs: ["overhead-press", "seated-dumbbell-press", "arnold-press", "kettlebell-press", "push-press", "seated-barbell-press", "single-arm-shoulder-press", "landmine-press"],
};

const curl: Movement = {
  id: "curl",
  camera: "sideOrFront",
  start: -0.6,
  target: 0.35,
  partialFault: "fullRange",
  measure(c) {
    const sides = sidesFor(c);
    if (!jointsVisible(c, sides, ARM)) return { value: null, status: "notVisible" };
    pushArm(c, sides);
    const ref = c.refs.forearm.value;
    if (!ref) return { value: null };
    return { value: Math.max(...sides.map((s) => (c.p(s, "elbow").y - c.p(s, "wrist").y) / ref)) };
  },
  checks: [{ id: "elbowDrift", view: "side", phase: "bottom", fault: (c) => fromVertical(c.p(c.side, "shoulder"), c.p(c.side, "elbow")) > 40 }],
  repChecks: [{
    id: "swing", view: "side",
    fault: (frames) => {
      const tilts = frames.map((f) => f.torsoTilt).filter((v): v is number => v !== null);
      return tilts.length > 2 && Math.max(...tilts) - Math.min(...tilts) > 15;
    },
  }],
  slugs: ["barbell-curl", "dumbbell-curl", "hammer-curl", "ez-bar-curl", "band-curl", "cable-curl", "concentration-curl", "reverse-curl"],
};

const bridge: Movement = {
  id: "bridge",
  camera: "side",
  start: 150,
  target: 168,
  partialFault: "hipsUp",
  measure(c) {
    const s = c.side;
    if (!jointsVisible(c, [s], ["shoulder", "hip", "knee"])) return { value: null, status: "notVisible" };
    // Nur liegend/angelehnt zählen (Schulter–Knie eher waagerecht)
    if (fromVertical(c.p(s, "knee"), c.p(s, "shoulder")) < 45) return { value: null, status: "position" };
    return { value: angle(c.p(s, "shoulder"), c.p(s, "hip"), c.p(s, "knee")) };
  },
  checks: [],
  repChecks: [],
  slugs: ["glute-bridge", "hip-thrust", "single-leg-glute-bridge", "b-stance-hip-thrust", "smith-hip-thrust", "frog-pump"],
};

export const MOVEMENTS: Record<MovementId, Movement> = { squat, pushup, lunge, press, curl, bridge };

/** Gemeinsame Prüfung für alle Übungen: Wiederholung zu schnell (ohne Kontrolle). */
export const TOO_FAST_MS = 900;

const SLUG_INDEX = new Map<string, MovementId>(
  MOVEMENT_IDS.flatMap((id) => MOVEMENTS[id].slugs.map((s) => [s, id] as const)),
);

/** Übung des Formchecks zu einer Bibliotheksübung (oder null, wenn nicht unterstützt). */
export function movementForSlug(slug: string | null | undefined): MovementId | null {
  return slug ? (SLUG_INDEX.get(slug) ?? null) : null;
}

export function isMovementId(v: unknown): v is MovementId {
  return typeof v === "string" && (MOVEMENT_IDS as readonly string[]).includes(v);
}

/** Bild-Kontext für eine Pose (Perspektive + kameranahe Seite). */
export function frameCtx(pose: Pose, aspect: number, refs: Refs, joints: readonly Joint[] = ["shoulder", "hip", "knee", "elbow", "wrist", "ankle"]): FrameCtx {
  return {
    pose, aspect, refs,
    view: detectView(pose, aspect),
    side: nearSide(pose, joints),
    p: (side, joint) => pt(pose, idx(side, joint), aspect),
  };
}

export { LM };

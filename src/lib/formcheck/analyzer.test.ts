import { describe, expect, it } from "vitest";
import { FormAnalyzer } from "./analyzer";
import { movementForSlug, MOVEMENTS } from "./movements";
import { detectView, LM, type Landmark } from "./pose";

type P = { x: number; y: number };
const rad = (d: number) => (d * Math.PI) / 180;
const H = 1; // Bildhöhe (normiert); Breite über aspect
const ASPECT = 16 / 9;

/** Baut eine vollständige Pose aus Punkten in Bildproportionen (x bereits mit aspect gestreckt). */
function pose(points: Partial<Record<keyof typeof LM, P>>, vis: Partial<Record<keyof typeof LM, number>> = {}): Landmark[] {
  const out: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  for (const [k, p] of Object.entries(points) as [keyof typeof LM, P][]) out[LM[k]] = { x: p.x / ASPECT, y: p.y / H, visibility: vis[k] ?? 0.95 };
  return out;
}

/** Kniebeuge seitlich: depth 0 = Stand, 1 = tief (Hüfte unter Knie). lean = zusätzliche Rumpfneigung. */
function squatSide(depth: number, lean = 0): Landmark[] {
  const ankle = { x: 0.9, y: 0.9 };
  const shinA = 8 + 30 * depth;
  const knee = { x: ankle.x + 0.21 * Math.sin(rad(shinA)), y: ankle.y - 0.21 * Math.cos(rad(shinA)) };
  const kneeAngle = 176 - 115 * depth;
  const thighDir = shinA - (180 - kneeAngle);
  const hip = { x: knee.x + 0.22 * Math.sin(rad(thighDir)), y: knee.y - 0.22 * Math.cos(rad(thighDir)) };
  const tilt = 6 + 38 * depth + lean;
  const sh = { x: hip.x + 0.26 * Math.sin(rad(tilt)), y: hip.y - 0.26 * Math.cos(rad(tilt)) };
  const el = { x: sh.x + 0.12, y: sh.y + 0.08 }, wr = { x: el.x + 0.14, y: el.y };
  const o = { x: -0.01, y: 0 };
  const sh2 = { x: sh.x + o.x, y: sh.y };
  return pose(
    {
      leftShoulder: sh, leftElbow: el, leftWrist: wr, leftHip: hip, leftKnee: knee, leftAnkle: ankle,
      rightShoulder: sh2, rightElbow: el, rightWrist: wr, rightHip: { x: hip.x - 0.01, y: hip.y }, rightKnee: knee, rightAnkle: ankle,
    },
    { rightShoulder: 0.6, rightElbow: 0.6, rightWrist: 0.6, rightHip: 0.6, rightKnee: 0.6, rightAnkle: 0.6 },
  );
}

/** Kniebeuge frontal; valgus = Knie fallen nach innen. */
function squatFront(depth: number, valgus = false): Landmark[] {
  const cx = 0.9;
  const pts: Partial<Record<keyof typeof LM, P>> = {};
  for (const [s, sx] of [["left", 1], ["right", -1]] as const) {
    const ankle = { x: cx + sx * 0.08, y: 0.9 };
    const kneeOff = valgus ? 0.08 - 0.04 * depth : 0.08 + 0.03 * depth;
    const knee = { x: cx + sx * kneeOff, y: ankle.y - 0.21 * (1 - 0.15 * depth) };
    const hip = { x: cx + sx * 0.06, y: knee.y - 0.22 * Math.cos(rad(85 * depth)) };
    const sh = { x: cx + sx * 0.08, y: hip.y - 0.26 };
    const cap = s === "left" ? "left" : "right";
    pts[`${cap}Ankle`] = ankle; pts[`${cap}Knee`] = knee; pts[`${cap}Hip`] = hip; pts[`${cap}Shoulder`] = sh;
    pts[`${cap}Elbow`] = { x: sh.x + sx * 0.02, y: sh.y + 0.13 }; pts[`${cap}Wrist`] = { x: sh.x + sx * 0.02, y: sh.y + 0.26 };
  }
  return pose(pts);
}

/** Liegestütz seitlich: depth 0 = oben, 1 = unten; sag = Hüfte hängt durch. */
function pushupSide(depth: number, sag = 0): Landmark[] {
  const wrist = { x: 0.6, y: 0.9 };
  const shoulderY = wrist.y - 0.3 * (1 - 0.7 * depth);
  const sh = { x: 0.6, y: shoulderY };
  const ankle = { x: 1.3, y: 0.88 };
  const hip = { x: (sh.x + ankle.x) / 2, y: (sh.y + ankle.y) / 2 + sag };
  const el = { x: 0.6 + 0.08 * depth, y: (sh.y + wrist.y) / 2 };
  const knee = { x: (hip.x + ankle.x) / 2, y: (hip.y + ankle.y) / 2 };
  return pose({
    leftShoulder: sh, leftElbow: el, leftWrist: wrist, leftHip: hip, leftKnee: knee, leftAnkle: ankle,
    rightShoulder: sh, rightElbow: el, rightWrist: wrist, rightHip: hip, rightKnee: knee, rightAnkle: ankle,
  }, { rightShoulder: 0.5, rightElbow: 0.5, rightWrist: 0.5, rightHip: 0.5, rightKnee: 0.5, rightAnkle: 0.5 });
}

/** Bizepscurl seitlich: curl 0 = Arm unten, 1 = oben; swing = Rumpfneigung während der Bewegung. */
function curlSide(curl: number, swing = 0): Landmark[] {
  const hip = { x: 0.9, y: 0.6 };
  const sh = { x: hip.x + 0.26 * Math.sin(rad(swing * curl)), y: hip.y - 0.26 * Math.cos(rad(swing * curl)) };
  const el = { x: sh.x, y: sh.y + 0.14 };
  const a = rad(170 * curl); // Unterarm dreht von unten (0°) nach oben
  const wr = { x: el.x + 0.13 * Math.sin(a), y: el.y + 0.13 * Math.cos(a) };
  const knee = { x: hip.x, y: hip.y + 0.2 }, ankle = { x: hip.x, y: hip.y + 0.4 };
  return pose({
    leftShoulder: sh, leftElbow: el, leftWrist: wr, leftHip: hip, leftKnee: knee, leftAnkle: ankle,
    rightShoulder: { x: sh.x - 0.01, y: sh.y }, rightElbow: el, rightWrist: wr, rightHip: hip, rightKnee: knee, rightAnkle: ankle,
  }, { rightShoulder: 0.4, rightElbow: 0.4, rightWrist: 0.4 });
}

/** Spielt eine Folge von Bewegungstiefen mit 30 Bildern/s ab. */
function play(a: FormAnalyzer, gen: (d: number) => Landmark[], reps: number, opts: { peak?: number; framesPerRep?: number; standFrames?: number } = {}) {
  const { peak = 1, framesPerRep = 60, standFrames = 20 } = opts;
  let t = (a as unknown as { lastT?: number }).lastT ?? 0;
  for (let i = 0; i < standFrames; i++) a.update(gen(0), (t += 33), ASPECT);
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i <= framesPerRep; i++) a.update(gen(peak * Math.sin((Math.PI * i) / framesPerRep)), (t += 33), ASPECT);
    for (let i = 0; i < 8; i++) a.update(gen(0), (t += 33), ASPECT);
  }
  (a as unknown as { lastT?: number }).lastT = t;
  return a.state;
}

describe("view detection", () => {
  it("tells side and front view apart", () => {
    expect(detectView(squatSide(0), ASPECT)).toBe("side");
    expect(detectView(squatFront(0), ASPECT)).toBe("front");
  });
});

describe("squat", () => {
  it("counts full reps from the side and flags none on clean reps", () => {
    const s = play(new FormAnalyzer("squat"), (d) => squatSide(d), 3);
    expect(s.reps).toBe(3);
    expect(s.cleanReps).toBe(3);
  });
  it("does not count shallow reps and reports depth", () => {
    const a = new FormAnalyzer("squat");
    const s = play(a, (d) => squatSide(d), 2, { peak: 0.75 });
    expect(s.reps).toBe(0);
    expect(s.partials).toBe(2);
    expect(a.summary().faults.depth).toBe(2);
  });
  it("ignores tiny movements", () => {
    const s = play(new FormAnalyzer("squat"), (d) => squatSide(d), 3, { peak: 0.2 });
    expect(s.reps + s.partials).toBe(0);
  });
  it("flags excessive forward lean from the side", () => {
    const a = new FormAnalyzer("squat");
    play(a, (d) => squatSide(d, 30 * d), 2);
    expect(a.state.reps).toBe(2);
    expect(a.summary().faults.chestUp).toBe(2);
  });
  it("counts from the front and flags knees caving in", () => {
    const clean = play(new FormAnalyzer("squat"), (d) => squatFront(d), 2);
    expect(clean.reps).toBe(2);
    expect(clean.cleanReps).toBe(2);
    const a = new FormAnalyzer("squat");
    play(a, (d) => squatFront(d, true), 2);
    expect(a.state.reps).toBe(2);
    expect(a.summary().faults.kneesIn).toBe(2);
  });
  it("flags reps that are too fast", () => {
    const a = new FormAnalyzer("squat");
    play(a, (d) => squatSide(d), 1, { framesPerRep: 18 });
    expect(a.state.reps).toBe(1);
    expect(a.summary().faults.tooFast).toBe(1);
  });
  it("waits while the body is not fully visible", () => {
    const a = new FormAnalyzer("squat");
    const p = squatSide(0).map((l, i) => (i === LM.leftKnee || i === LM.rightKnee ? { ...l, visibility: 0.1 } : l));
    expect(a.update(p, 0, ASPECT).status).toBe("notVisible");
    expect(a.update(null, 33, ASPECT).status).toBe("noPose");
  });
});

describe("push-up", () => {
  it("counts reps only in push-up position and flags sagging hips", () => {
    const a = new FormAnalyzer("pushup");
    expect(play(a, (d) => pushupSide(d), 2).reps).toBe(2);
    expect(a.state.cleanReps).toBe(2);
    const b = new FormAnalyzer("pushup");
    play(b, (d) => pushupSide(d, 0.06 + 0.04 * d), 2);
    expect(b.summary().faults.hipSag).toBe(2);
    // Stehend (Arme hängen) wird nicht gezählt
    const c = new FormAnalyzer("pushup");
    expect(c.update(curlSide(0), 0, ASPECT).status).toBe("position");
  });
});

describe("curl", () => {
  it("counts curls and flags swinging", () => {
    const a = new FormAnalyzer("curl");
    expect(play(a, (d) => curlSide(d), 3).reps).toBe(3);
    expect(a.state.cleanReps).toBe(3);
    const b = new FormAnalyzer("curl");
    play(b, (d) => curlSide(d, 25), 2);
    expect(b.state.reps).toBe(2);
    expect(b.summary().faults.swing).toBe(2);
  });
});

describe("slug mapping", () => {
  it("maps library exercises to movements", () => {
    expect(movementForSlug("goblet-squat")).toBe("squat");
    expect(movementForSlug("push-up")).toBe("pushup");
    expect(movementForSlug("hip-thrust")).toBe("bridge");
    expect(movementForSlug("bench-press")).toBeNull();
    expect(movementForSlug(null)).toBeNull();
  });
  it("has no slug in two movements", () => {
    const all = Object.values(MOVEMENTS).flatMap((m) => m.slugs);
    expect(new Set(all).size).toBe(all.length);
  });
});

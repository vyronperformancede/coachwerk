/**
 * Haltungs-Check aus einer Kamera-Pose (MediaPipe, 33 Punkte, Koordinaten 0…1). Reine Funktionen für Unit-Tests.
 * Vorne: Schulter- und Beckenschiefstand (Grad) und seitliche Kopfverschiebung (% der Schulterbreite).
 * Seitlich: Kopf vor der Schulter und Schulter vor der Hüfte (% der Rumpflänge).
 * Grobe Orientierung, keine medizinische Diagnose.
 */
import { LM, visible, type Pose } from "@/lib/formcheck/pose";

export type PostureView = "front" | "side";
export type PostureMetric = "shoulderTilt" | "hipTilt" | "headShift" | "headForward" | "shoulderForward";
export type Level = "ok" | "mild" | "strong";

export interface PostureResult {
  view: PostureView;
  metrics: Partial<Record<PostureMetric, number>>;
  levels: Partial<Record<PostureMetric, Level>>;
  score: number;
}

const EAR = { left: 7, right: 8 } as const;
const r1 = (n: number) => Math.round(n * 10) / 10;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Neigung einer Linie zur Waagerechten in Grad; positiv = linker Punkt (aus Sicht der Person) tiefer. */
function tilt(pose: Pose, left: number, right: number, aspect: number): number {
  const l = pose[left], r = pose[right];
  const dx = Math.abs((l.x - r.x) * aspect);
  const dy = l.y - r.y; // y wächst nach unten
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** Messwerte eines einzelnen Bildes oder null, wenn die nötigen Punkte nicht sichtbar sind. */
export function measurePose(pose: Pose, view: PostureView, aspect: number): Partial<Record<PostureMetric, number>> | null {
  if (view === "front") {
    if (!visible(pose, [LM.nose, LM.leftShoulder, LM.rightShoulder, LM.leftHip, LM.rightHip])) return null;
    const ls = pose[LM.leftShoulder], rs = pose[LM.rightShoulder];
    const width = Math.abs(ls.x - rs.x);
    if (width < 0.05) return null; // steht nicht frontal
    const mid = (ls.x + rs.x) / 2;
    return {
      shoulderTilt: tilt(pose, LM.leftShoulder, LM.rightShoulder, aspect),
      hipTilt: tilt(pose, LM.leftHip, LM.rightHip, aspect),
      // Kamerabild ungespiegelt: positiv = zur linken Körperseite der Person
      headShift: ((pose[LM.nose].x - mid) / width) * 100,
    };
  }
  // Seitlich: die besser sichtbare Körperseite nehmen
  const side = (pose[EAR.left]?.visibility ?? 0) + (pose[LM.leftShoulder]?.visibility ?? 0) >= (pose[EAR.right]?.visibility ?? 0) + (pose[LM.rightShoulder]?.visibility ?? 0) ? "left" : "right";
  const ear = EAR[side], sh = side === "left" ? LM.leftShoulder : LM.rightShoulder, hip = side === "left" ? LM.leftHip : LM.rightHip;
  if (!visible(pose, [ear, sh, hip, LM.nose], 0.4)) return null;
  const torso = Math.hypot((pose[sh].x - pose[hip].x) * aspect, pose[sh].y - pose[hip].y);
  if (torso < 0.05) return null;
  // Blickrichtung: Nase liegt vor dem Ohr
  const dir = Math.sign(pose[LM.nose].x - pose[ear].x) || 1;
  return {
    headForward: (((pose[ear].x - pose[sh].x) * aspect * dir) / torso) * 100,
    shoulderForward: (((pose[sh].x - pose[hip].x) * aspect * dir) / torso) * 100,
  };
}

const LIMITS: Record<PostureMetric, { mild: number; strong: number; weight: number }> = {
  shoulderTilt: { mild: 2, strong: 4, weight: 6 },
  hipTilt: { mild: 2, strong: 4, weight: 6 },
  headShift: { mild: 6, strong: 12, weight: 1.5 },
  headForward: { mild: 12, strong: 22, weight: 2 },
  shoulderForward: { mild: 10, strong: 18, weight: 1.5 },
};

export function levelOf(metric: PostureMetric, value: number): Level {
  const v = metric === "headForward" || metric === "shoulderForward" ? value : Math.abs(value);
  const l = LIMITS[metric];
  return v >= l.strong ? "strong" : v >= l.mild ? "mild" : "ok";
}

/** Fasst mehrere Bilder (Median je Wert) zu einem Ergebnis zusammen; null bei weniger als 5 brauchbaren Bildern. */
export function summarizePosture(samples: Partial<Record<PostureMetric, number>>[], view: PostureView): PostureResult | null {
  if (samples.length < 5) return null;
  const keys: PostureMetric[] = view === "front" ? ["shoulderTilt", "hipTilt", "headShift"] : ["headForward", "shoulderForward"];
  const metrics: PostureResult["metrics"] = {};
  const levels: PostureResult["levels"] = {};
  let penalty = 0;
  for (const k of keys) {
    const vals = samples.map((s) => s[k]).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    if (vals.length < 5) continue;
    const v = r1(median(vals));
    metrics[k] = v;
    levels[k] = levelOf(k, v);
    const over = (k === "headForward" || k === "shoulderForward" ? v : Math.abs(v)) - LIMITS[k].mild;
    if (over > 0) penalty += over * LIMITS[k].weight;
  }
  if (!Object.keys(metrics).length) return null;
  return { view, metrics, levels, score: Math.max(0, Math.min(100, Math.round(100 - penalty))) };
}

/** Passende Übungen je auffälligem Wert (Schlüssel für Texte unter everyday.posture.fix.*). */
export function postureFixes(result: PostureResult): PostureMetric[] {
  return (Object.entries(result.levels) as [PostureMetric, Level][]).filter(([, l]) => l !== "ok").map(([k]) => k);
}

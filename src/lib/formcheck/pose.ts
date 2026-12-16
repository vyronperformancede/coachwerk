/**
 * Hilfsfunktionen für die Körperpunkte der Pose-Erkennung (MediaPipe Pose Landmarker, 33 Punkte, Koordinaten 0…1).
 * Reine Funktionen ohne Browser-Abhängigkeit, damit sie in Unit-Tests laufen.
 */

export interface Landmark { x: number; y: number; z?: number; visibility?: number }
export type Pose = readonly Landmark[];
export type Side = "left" | "right";
export type View = "side" | "front" | "diagonal";

/** Indizes laut MediaPipe-Modellkarte (aus Sicht der Person: left = linke Körperseite). */
export const LM = {
  nose: 0,
  leftShoulder: 11, rightShoulder: 12,
  leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16,
  leftHip: 23, rightHip: 24,
  leftKnee: 25, rightKnee: 26,
  leftAnkle: 27, rightAnkle: 28,
  leftHeel: 29, rightHeel: 30,
  leftFoot: 31, rightFoot: 32,
} as const;

export type Joint = "shoulder" | "elbow" | "wrist" | "hip" | "knee" | "ankle";

/** Verbindungen für das gezeichnete Skelett. */
export const SKELETON: readonly [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 31], [28, 32], [27, 29], [28, 30],
];

export const MIN_VISIBILITY = 0.5;

export function idx(side: Side, joint: Joint): number {
  const key = `${side}${joint[0].toUpperCase()}${joint.slice(1)}` as keyof typeof LM;
  return LM[key];
}

export interface Pt { x: number; y: number }

/** Punkt in Bildproportionen (x mit Seitenverhältnis gestreckt), damit Winkel und Längen stimmen. */
export function pt(pose: Pose, i: number, aspect: number): Pt {
  const l = pose[i];
  return { x: l.x * aspect, y: l.y };
}

export function visible(pose: Pose, indices: readonly number[], min = MIN_VISIBILITY): boolean {
  return indices.every((i) => {
    const l = pose[i];
    return !!l && (l.visibility ?? 1) >= min && l.x > -0.05 && l.x < 1.05 && l.y > -0.05 && l.y < 1.05;
  });
}

export function visibilityOf(pose: Pose, indices: readonly number[]): number {
  return indices.reduce((s, i) => s + (pose[i]?.visibility ?? 1), 0);
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Innenwinkel ABC in Grad (0…180). */
export function angle(a: Pt, b: Pt, c: Pt): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const n = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (n === 0) return 180;
  const cos = Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / n));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Neigung der Strecke from→to gegenüber der Senkrechten in Grad (0 = senkrecht, 90 = waagerecht). */
export function fromVertical(from: Pt, to: Pt): number {
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  if (dx === 0 && dy === 0) return 0;
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/**
 * Kameraperspektive aus dem Verhältnis Schulterbreite zu Rumpflänge:
 * frontal ≈ 0,6–0,9, seitlich ≈ 0–0,2. Dazwischen „schräg“ (perspektivabhängige Prüfungen ruhen dann).
 */
export function detectView(pose: Pose, aspect: number): View {
  const ls = pt(pose, LM.leftShoulder, aspect), rs = pt(pose, LM.rightShoulder, aspect);
  const lh = pt(pose, LM.leftHip, aspect), rh = pt(pose, LM.rightHip, aspect);
  const torso = dist(mid(ls, rs), mid(lh, rh));
  if (torso <= 0) return "diagonal";
  const ratio = dist(ls, rs) / torso;
  if (ratio < 0.3) return "side";
  if (ratio > 0.45) return "front";
  return "diagonal";
}

/** Körperseite, die der Kamera zugewandt ist (bessere Sichtbarkeit der benötigten Gelenke). */
export function nearSide(pose: Pose, joints: readonly Joint[]): Side {
  const l = visibilityOf(pose, joints.map((j) => idx("left", j)));
  const r = visibilityOf(pose, joints.map((j) => idx("right", j)));
  return l >= r ? "left" : "right";
}

/** Gleitendes Perzentil über die letzten Messwerte (robuste Referenzlängen, unempfindlich gegen Ausreißer). */
export class RollingRef {
  private values: number[] = [];
  constructor(private size = 150, private q = 0.9) {}
  push(v: number) {
    if (!Number.isFinite(v) || v <= 0) return;
    this.values.push(v);
    if (this.values.length > this.size) this.values.shift();
  }
  get value(): number | null {
    if (this.values.length < 3) return null;
    const s = [...this.values].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(this.q * (s.length - 1)))];
  }
}

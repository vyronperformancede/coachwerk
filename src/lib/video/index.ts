/** Hilfsfunktionen für Videoanalyse und Bildschirmaufnahmen (rein geometrisch, keine Bewegungsbewertung). */
export type Point = [number, number];
export const ANNOTATION_KINDS = ["line", "arrow", "angle", "circle", "freehand", "text", "comment", "audio"] as const;
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number];
export const DRAW_KINDS = ["line", "arrow", "angle", "circle", "freehand", "text"] as const;
export const POINTS_NEEDED: Record<string, number> = { line: 2, arrow: 2, angle: 3, circle: 2, text: 1 };
export const COLORS = ["#CFAE5A", "#F5F5F5", "#E5484D", "#3FB67A", "#5B9BD5"] as const;
export const SPEEDS = [0.1, 0.25, 0.5, 1, 1.5, 2] as const;
/** Standarddauer, wie lange eine Markierung ohne Endzeit sichtbar bleibt (Sekunden). */
export const DEFAULT_VISIBLE = 2;

export interface Annotation {
  id: string; track: "main" | "compare"; t_start: number; t_end: number | null; kind: AnnotationKind;
  points: Point[]; color: string; body: string | null; audio_file_id: string | null;
}

export const clamp01 = (n: number) => Math.min(1, Math.max(0, Math.round(n * 10000) / 10000));

/** Winkel am Scheitel b (Grad) zwischen a–b–c; aspect = Breite/Höhe des Videos, da Punkte normiert sind. */
export function angleDeg(a: Point, b: Point, c: Point, aspect = 1): number {
  const v1 = [(a[0] - b[0]) * aspect, a[1] - b[1]], v2 = [(c[0] - b[0]) * aspect, c[1] - b[1]];
  const l1 = Math.hypot(v1[0], v1[1]), l2 = Math.hypot(v2[0], v2[1]);
  if (!l1 || !l2) return 0;
  const cos = Math.min(1, Math.max(-1, (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2)));
  return Math.round((Math.acos(cos) * 180) / Math.PI * 10) / 10;
}

export function visibleAt(a: Pick<Annotation, "t_start" | "t_end" | "kind">, t: number): boolean {
  if (a.kind === "comment" || a.kind === "audio") return false;
  const end = a.t_end ?? a.t_start + DEFAULT_VISIBLE;
  return t >= a.t_start - 0.04 && t <= end;
}

export function formatTime(t: number): string {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60), s = Math.floor(t % 60), cs = Math.floor((t % 1) * 100);
  return `${m}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

/** Freihandlinien ausdünnen (max. 200 Punkte, Mindestabstand), damit sie in die Datenbank-Grenzen passen. */
export function simplify(points: Point[], minDist = 0.004, max = 200): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDist) out.push(p);
  }
  if (out.length <= max) return out;
  const step = out.length / max;
  return Array.from({ length: max }, (_, i) => out[Math.floor(i * step)]).concat([out.at(-1)!]).slice(0, max);
}

/** Bevorzugtes Aufnahmeformat des Browsers für Bildschirmaufnahmen. */
export const RECORDER_MIME_CANDIDATES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
/** Grenzen für Bildschirmaufnahmen: Dauer und Größe (Speicher-Bucket max. 50 MB). */
export const RECORDING_MAX_SECONDS = 7 * 60;
export const RECORDING_MAX_BYTES = 48 * 1024 * 1024;
export const RECORDING_VIDEO_BPS = 800_000;

/**
 * Wochen-Video im Browser zeichnen (Canvas 1080×1920, ohne Ton): Intro, eine Szene je Kennzahl mit
 * hochzählendem Wert und Fortschrittsring, Abspann mit Übersicht. Läuft vollständig lokal; aufgenommen
 * wird per MediaRecorder (MP4, sonst WebM). Nichts wird hochgeladen oder gespeichert.
 */
import { countUp, easeOut, sceneAlpha, sceneAt, scenesFor, totalSeconds, type Scene, type WeekStat } from "@/lib/progress/week-recap";

export const VIDEO_W = 1080;
export const VIDEO_H = 1920;
const FPS = 30;

export interface VideoStat {
  key: WeekStat;
  /** Zielwert (für das Hochzählen) */
  value: number;
  digits: number;
  /** Vorzeichen zeigen (Gewichtsveränderung) */
  signed: boolean;
  unit: string | null;
  label: string;
  /** Zusatzzeile, z. B. Vergleich zur Vorwoche oder bester Bestwert */
  sub: string | null;
  /** Vergleich: true = besser/mehr, false = weniger, null = neutral */
  up: boolean | null;
}

export interface VideoData {
  locale: string;
  kicker: string;
  title: string;
  range: string;
  stats: VideoStat[];
  outroTitle: string;
  outroText: string;
  /** Abspann unten (z. B. Link) – null blendet ihn aus */
  footer: string | null;
  accent: string;
  logo: CanvasImageSource | null;
  logoRatio: number;
  font: string;
}

export function videoScenes(data: VideoData): Scene[] {
  return scenesFor(data.stats.map((s) => s.key));
}

export function videoSeconds(data: VideoData): number {
  return totalSeconds(videoScenes(data));
}

function fmt(n: number, s: VideoStat, locale: string): string {
  const abs = new Intl.NumberFormat(locale, { minimumFractionDigits: s.digits, maximumFractionDigits: s.digits }).format(Math.abs(n));
  if (!s.signed) return n < 0 ? `−${abs}` : abs;
  return `${n < 0 ? "−" : n > 0 ? "+" : "±"}${abs}`;
}

function rgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const v = m ? parseInt(m[1], 16) : 0xcfae5a;
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}

/** Schriftgröße so weit verkleinern, dass der Text in die Breite passt. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number, family: string): number {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 24 && ctx.measureText(text).width > maxWidth) {
    s -= 4;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

function centerText(ctx: CanvasRenderingContext2D, text: string, y: number, opts: { size: number; weight?: number; color: string; family: string; maxWidth?: number; spacing?: number }) {
  const weight = opts.weight ?? 400;
  fitFont(ctx, text, weight, opts.size, opts.maxWidth ?? VIDEO_W - 160, opts.family);
  ctx.fillStyle = opts.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (opts.spacing && "letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${opts.spacing}px`;
  ctx.fillText(text, VIDEO_W / 2, y);
  if (opts.spacing && "letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
}

function background(ctx: CanvasRenderingContext2D, t: number, accent: string) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#080808";
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  // langsam wandernder Schein im Akzent
  const cy = VIDEO_H * (0.42 + 0.05 * Math.sin(t * 0.6));
  const g = ctx.createRadialGradient(VIDEO_W / 2, cy, 0, VIDEO_W / 2, cy, VIDEO_W * 0.85);
  g.addColorStop(0, rgba(accent, 0.24));
  g.addColorStop(1, "rgba(8,8,8,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
}

function header(ctx: CanvasRenderingContext2D, data: VideoData) {
  if (!data.logo) return;
  const h = 120;
  const w = Math.min(560, h * data.logoRatio);
  const hh = w / data.logoRatio;
  ctx.drawImage(data.logo, (VIDEO_W - w) / 2, 130 + (h - hh) / 2, w, hh);
}

function progressDots(ctx: CanvasRenderingContext2D, count: number, active: number, accent: string) {
  const gap = 18;
  const w = Math.min(120, (VIDEO_W - 240 - gap * (count - 1)) / Math.max(1, count));
  const total = count * w + (count - 1) * gap;
  let x = (VIDEO_W - total) / 2;
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = i <= active ? accent : "rgba(255,255,255,0.18)";
    ctx.fillRect(x, 330, w, 8);
    x += w + gap;
  }
}

function drawIntro(ctx: CanvasRenderingContext2D, data: VideoData, local: number) {
  const p = easeOut(local / 0.9);
  const shift = (1 - p) * 60;
  ctx.globalAlpha *= p;
  centerText(ctx, data.kicker.toLocaleUpperCase(data.locale), 820 + shift, { size: 44, weight: 800, color: data.accent, family: data.font, spacing: 8 });
  centerText(ctx, data.title.toLocaleUpperCase(data.locale), 960 + shift, { size: 136, weight: 800, color: "#F5F5F5", family: data.font });
  const bar = 220 * easeOut((local - 0.3) / 0.8);
  ctx.fillStyle = data.accent;
  ctx.fillRect((VIDEO_W - bar) / 2, 1010 + shift, bar, 10);
  centerText(ctx, data.range, 1110 + shift, { size: 56, color: "#BDBDBD", family: data.font });
}

function drawStat(ctx: CanvasRenderingContext2D, data: VideoData, stat: VideoStat, index: number, local: number, duration: number) {
  progressDots(ctx, data.stats.length, index, data.accent);
  const cx = VIDEO_W / 2;
  const cy = 880;
  const r = 330;
  // Ring
  ctx.lineWidth = 22;
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  const ring = easeOut(local / (duration * 0.6));
  ctx.strokeStyle = data.accent;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring);
  ctx.stroke();
  ctx.lineCap = "butt";

  const shown = countUp(stat.value, local, duration, stat.digits);
  const big = fmt(shown, stat, data.locale);
  const pop = 1 + 0.06 * Math.max(0, 1 - Math.abs(local - duration * 0.62) / 0.25);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);
  ctx.translate(-cx, -cy);
  centerText(ctx, big, cy + (stat.unit ? 20 : 75), { size: 230, weight: 800, color: data.accent, family: data.font, maxWidth: 2 * r - 90 });
  if (stat.unit) centerText(ctx, stat.unit, cy + 160, { size: 76, weight: 800, color: data.accent, family: data.font, maxWidth: 2 * r - 120 });
  ctx.restore();

  const p = easeOut((local - 0.2) / 0.7);
  ctx.globalAlpha *= Math.max(0, p);
  centerText(ctx, stat.label, 1350 + (1 - p) * 40, { size: 70, weight: 800, color: "#F5F5F5", family: data.font });
  if (stat.sub) {
    const color = stat.up === true ? "#7BD88F" : stat.up === false ? "#BDBDBD" : "#BDBDBD";
    centerText(ctx, stat.sub, 1440 + (1 - p) * 40, { size: 46, color, family: data.font });
  }
}

function drawOutro(ctx: CanvasRenderingContext2D, data: VideoData, local: number) {
  const p = easeOut(local / 0.8);
  ctx.globalAlpha *= p;
  centerText(ctx, data.outroTitle, 620, { size: 104, weight: 800, color: "#F5F5F5", family: data.font });
  ctx.fillStyle = data.accent;
  ctx.fillRect((VIDEO_W - 180) / 2, 670, 180, 8);

  // Übersicht: zwei Spalten
  const stats = data.stats;
  const colW = 430;
  const rowH = 250;
  const left = (VIDEO_W - colW * 2) / 2;
  stats.forEach((s, i) => {
    const appear = easeOut((local - 0.25 - i * 0.12) / 0.5);
    if (appear <= 0) return;
    const col = stats.length === 1 ? 0.5 : i % 2;
    const row = Math.floor(i / 2);
    const x = left + col * colW + colW / 2;
    const y = 880 + row * rowH + (1 - appear) * 30;
    ctx.save();
    ctx.globalAlpha *= appear;
    ctx.textAlign = "center";
    const text = `${fmt(s.value, s, data.locale)}${s.unit ? ` ${s.unit}` : ""}`;
    fitFont(ctx, text, 800, 112, colW - 40, data.font);
    ctx.fillStyle = data.accent;
    ctx.fillText(text, x, y);
    fitFont(ctx, s.label, 400, 42, colW - 40, data.font);
    ctx.fillStyle = "#D8D8D8";
    ctx.fillText(s.label, x, y + 66);
    ctx.restore();
  });

  const textY = 880 + Math.ceil(stats.length / 2) * rowH + 20;
  centerText(ctx, data.outroText, Math.min(textY, 1640), { size: 46, color: "#BDBDBD", family: data.font });
  if (data.footer) centerText(ctx, data.footer, 1760, { size: 50, weight: 800, color: data.accent, family: data.font });
}

/** Ein Bild des Videos zum Zeitpunkt t (Sekunden). */
export function drawFrame(ctx: CanvasRenderingContext2D, data: VideoData, t: number) {
  const scenes = videoScenes(data);
  const { scene, index, local, duration } = sceneAt(scenes, t);
  background(ctx, t, data.accent);
  ctx.globalAlpha = 1;
  header(ctx, data);
  ctx.save();
  ctx.globalAlpha = sceneAlpha(local, duration, index === 0, index === scenes.length - 1);
  if (scene.kind === "intro") drawIntro(ctx, data, local);
  else if (scene.kind === "stat") drawStat(ctx, data, data.stats[scene.index], scene.index, local, duration);
  else drawOutro(ctx, data, local);
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** Bild laden (für Logo); `null` bei Fehler. Fremde Bilder mit CORS, damit das Canvas aufnehmbar bleibt. */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Video in Echtzeit aufnehmen: zeichnet über `onFrame` auf das übergebene Canvas (das zugleich die Vorschau ist)
 * und liefert die Datei. Abbrechen über das AbortSignal.
 */
export async function recordVideo(canvas: HTMLCanvasElement, data: VideoData, mime: string, onProgress: (p: number) => void, signal?: AbortSignal): Promise<Blob> {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  const total = videoSeconds(data);
  const stream = canvas.captureStream(FPS);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => (signal?.aborted ? reject(new Error("aborted")) : resolve(new Blob(chunks, { type: mime.split(";")[0] })));
    recorder.onerror = () => reject(new Error("recorder"));
  });
  drawFrame(ctx, data, 0);
  recorder.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - start) / 1000;
      drawFrame(ctx, data, Math.min(elapsed, total));
      onProgress(Math.min(1, elapsed / total));
      // kurz auf dem letzten Bild stehen bleiben
      if (elapsed >= total + 0.4 || signal?.aborted) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  return done;
}

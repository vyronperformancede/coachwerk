/**
 * Fortschritts-Zeitraffer: Fortschrittsfotos einer Ansicht nacheinander mit Überblendung und Datum,
 * im Browser gezeichnet (Canvas) und per MediaRecorder aufgenommen. Nichts wird hochgeladen.
 */
export const TL_W = 1080;
export const TL_H = 1350;
export const TL_SPEEDS = { slow: 1.6, normal: 1.0, fast: 0.6 } as const;
export type TimelapseSpeed = keyof typeof TL_SPEEDS;
const FPS = 30;

/** Welches Foto bei Sekunde `t` zu sehen ist und wie weit die Überblendung zum nächsten ist (0…1). */
export function frameAt(t: number, count: number, per: number): { i: number; next: number; mix: number } {
  if (count <= 0) return { i: 0, next: 0, mix: 0 };
  const fade = Math.min(0.35, per * 0.4);
  const i = Math.min(count - 1, Math.max(0, Math.floor(t / per)));
  const local = t - i * per;
  const next = Math.min(count - 1, i + 1);
  const mix = next !== i && local > per - fade ? (local - (per - fade)) / fade : 0;
  return { i, next, mix: Math.min(1, Math.max(0, mix)) };
}

/** Gesamtdauer in Sekunden (letztes Bild bleibt etwas länger stehen). */
export const timelapseSeconds = (count: number, per: number) => count * per + Math.min(1.2, per);

export interface TimelapseFrame { img: CanvasImageSource & { width: number; height: number }; label: string }

function cover(ctx: CanvasRenderingContext2D, img: TimelapseFrame["img"], alpha: number) {
  const s = Math.max(TL_W / img.width, TL_H / img.height);
  const w = img.width * s, h = img.height * s;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, (TL_W - w) / 2, (TL_H - h) / 2, w, h);
  ctx.globalAlpha = 1;
}

export function drawTimelapse(ctx: CanvasRenderingContext2D, frames: TimelapseFrame[], t: number, per: number, opts: { dates: boolean; accent: string; brand: string }) {
  ctx.fillStyle = "#080808";
  ctx.fillRect(0, 0, TL_W, TL_H);
  if (!frames.length) return;
  const { i, next, mix } = frameAt(t, frames.length, per);
  cover(ctx, frames[i].img, 1);
  if (mix > 0) cover(ctx, frames[next].img, mix);
  // Leiste unten: Datum und Fortschrittsbalken
  const g = ctx.createLinearGradient(0, TL_H - 260, 0, TL_H);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.75)");
  ctx.fillStyle = g;
  ctx.fillRect(0, TL_H - 260, TL_W, 260);
  if (opts.dates) {
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 64px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(frames[mix > 0.5 ? next : i].label, 64, TL_H - 110);
  }
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(64, TL_H - 70, TL_W - 128, 8);
  ctx.fillStyle = opts.accent;
  ctx.fillRect(64, TL_H - 70, (TL_W - 128) * Math.min(1, (i + mix + 1) / frames.length), 8);
  ctx.font = "600 34px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillStyle = opts.accent;
  ctx.textAlign = "right";
  ctx.fillText(opts.brand, TL_W - 64, 84);
  ctx.textAlign = "left";
}

export async function recordTimelapse(frames: TimelapseFrame[], per: number, mime: string, opts: { dates: boolean; accent: string; brand: string }, onProgress: (p: number) => void): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = TL_W;
  canvas.height = TL_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  const stream = canvas.captureStream(FPS);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime.split(";")[0] }));
    recorder.onerror = () => reject(new Error("recorder"));
  });
  const total = timelapseSeconds(frames.length, per);
  drawTimelapse(ctx, frames, 0, per, opts);
  recorder.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = (performance.now() - start) / 1000;
      drawTimelapse(ctx, frames, Math.min(t, total), per, opts);
      onProgress(Math.min(1, t / total));
      if (t >= total) resolve(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  return done;
}

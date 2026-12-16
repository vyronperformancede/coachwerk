/**
 * Reel aus den Folien eines Erfolgsposts im Browser erzeugen (9:16, ohne Ton): sanfter Zoom je Folie und
 * Überblendung. Läuft vollständig lokal (Canvas + MediaRecorder); nichts wird hochgeladen oder gespeichert.
 */
export const REEL_SECONDS_PER_SLIDE = 2.8;
const FADE_SECONDS = 0.5;
const FPS = 30;
const W = 1080;
const H = 1920;

/** Bestes verfügbares Videoformat: MP4 (Instagram-tauglich), sonst WebM. `null`, wenn nicht unterstützt. */
export function pickVideoMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates = ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}

/** Zoomfaktor einer Folie zum Zeitpunkt p (0…1): langsam von 1,0 auf 1,06 */
export function zoomAt(p: number): number {
  return 1 + 0.06 * Math.min(1, Math.max(0, p));
}

/** Deckkraft einer Folie bei lokaler Zeit s (Sekunden), Ein- und Ausblenden außer am Anfang/Ende */
export function alphaAt(s: number, first: boolean, last: boolean): number {
  if (!first && s < FADE_SECONDS) return s / FADE_SECONDS;
  if (!last && s > REEL_SECONDS_PER_SLIDE - FADE_SECONDS) return Math.max(0, (REEL_SECONDS_PER_SLIDE - s) / FADE_SECONDS);
  return 1;
}

async function loadImage(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return createImageBitmap(await res.blob());
}

export async function renderReel(urls: string[], mime: string, onProgress: (p: number) => void): Promise<Blob> {
  const images = await Promise.all(urls.map(loadImage));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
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

  const total = images.length * REEL_SECONDS_PER_SLIDE;
  const draw = (img: ImageBitmap, local: number, alpha: number) => {
    const z = zoomAt(local / REEL_SECONDS_PER_SLIDE);
    const w = W * z;
    const h = H * z;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  };
  const frame = (elapsed: number) => {
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#080808";
    ctx.fillRect(0, 0, W, H);
    const i = Math.min(images.length - 1, Math.floor(elapsed / REEL_SECONDS_PER_SLIDE));
    const local = elapsed - i * REEL_SECONDS_PER_SLIDE;
    // Vorherige Folie blendet aus, während die aktuelle einblendet
    if (i > 0 && local < FADE_SECONDS) draw(images[i - 1], REEL_SECONDS_PER_SLIDE - FADE_SECONDS + local, 1);
    draw(images[i], local, alphaAt(local, i === 0, i === images.length - 1));
    ctx.globalAlpha = 1;
  };

  frame(0);
  recorder.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - start) / 1000;
      frame(Math.min(elapsed, total - 0.001));
      onProgress(Math.min(1, elapsed / total));
      if (elapsed >= total) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  images.forEach((im) => im.close());
  return done;
}

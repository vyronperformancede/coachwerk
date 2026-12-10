// Erzeugt Marken-Assets (public/brand/*) und App-Icons (public/icons/*, src/app/icon.png)
// aus den Original-Logos (transparente PNGs). Bei Logo-Tausch erneut ausführen:
//   pnpm icons <ordner-mit-originalen>
// Erwartete Dateien im Ordner: vyron-emblem.png, vyron-wortmarke.png, a-i-1.png, vyron-a-i-1-hauptlogo.png
// Ohne Ordner werden nur die Icons aus assets/brand/mark.png neu erzeugt.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BG = "#080808";
const src = process.argv[2];
await mkdir("public/brand", { recursive: true });

const trimmed = (file) => sharp(path.join(src, file)).trim({ threshold: 1 });
if (src) {
  // Quelle für Icons (PNG) und Web-Varianten (WebP, klein; werden direkt ausgeliefert)
  await trimmed("vyron-emblem.png").resize({ width: 1024 }).png({ compressionLevel: 9 }).toFile("assets/brand/mark.png");
  await trimmed("vyron-emblem.png").resize({ width: 256 }).webp({ quality: 90, alphaQuality: 100 }).toFile("public/brand/mark.webp");
  await trimmed("vyron-wortmarke.png").resize({ height: 96 }).webp({ quality: 90, alphaQuality: 100 }).toFile("public/brand/wordmark.webp");
  await trimmed("a-i-1.png").resize({ height: 72 }).webp({ quality: 90, alphaQuality: 100 }).toFile("public/brand/a-i-1.webp");
  await trimmed("vyron-a-i-1-hauptlogo.png").resize({ width: 960 }).webp({ quality: 88, alphaQuality: 100 }).toFile("public/brand/logo-full.webp");
}

const mark = "assets/brand/mark.png";
// Kleine PNG-Variante für das Open-Graph-Bild (next/og kann kein WebP)
await sharp(mark).resize({ width: 360 }).png({ compressionLevel: 9 }).toFile("assets/brand/og-mark.png");
/** Emblem mittig auf dunklem Quadrat; pad = Anteil Rand je Seite */
async function square(size, pad, background = BG) {
  const inner = Math.round(size * (1 - 2 * pad));
  const emblem = await sharp(mark).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } }).composite([{ input: emblem, gravity: "center" }]).png();
}
await (await square(192, 0.1)).toFile("public/icons/icon-192.png");
await (await square(512, 0.1)).toFile("public/icons/icon-512.png");
await (await square(512, 0.2)).toFile("public/icons/icon-maskable-512.png");
await (await square(180, 0.12)).toFile("public/icons/apple-touch-icon.png");
await sharp(await (await square(64, 0.04, { r: 0, g: 0, b: 0, alpha: 0 })).toBuffer()).resize(32, 32).toFile("src/app/icon.png");
console.log("Marken-Assets und Icons erzeugt.");

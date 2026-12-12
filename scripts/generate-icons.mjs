// Übernimmt das freigegebene Branding-Paket „A-I-1 by VYRON“ in das Portal.
//   pnpm icons <pfad>/AI1-by-VYRON-Logo-Paket
//
// Regeln (README des Pakets): Logos werden NICHT neu gezeichnet, umgefärbt, beschnitten oder verzerrt.
// Erlaubt und hier ausschließlich verwendet: unveränderte Kopie sowie proportionales Verkleinern
// (gleiches Seitenverhältnis, kein Trim, kein Filter) für kleinere Web-Dateien.
import sharp from "sharp";
import { copyFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { generateAppIcons } from "./app-icons.mjs";

const pkg = process.argv[2];
if (!pkg) {
  console.error("Aufruf: pnpm icons <ordner-des-branding-pakets>");
  process.exit(1);
}
const OUT = "public/branding";
const ICONS = `${OUT}/icons`;
const ARCHIVE = "assets/brand/ai1";
await mkdir(ICONS, { recursive: true });
await mkdir(ARCHIVE, { recursive: true });
const p = (...s) => path.join(pkg, ...s);

/** Proportional verkleinern (Breite), Seitenverhältnis bleibt exakt erhalten. */
async function scale(src, width, out) {
  const img = sharp(src);
  const { width: w } = await img.metadata();
  if (w < width) throw new Error(`${src}: Quelle kleiner als Zielbreite`);
  const pipe = img.resize({ width, kernel: "lanczos3" });
  await (out.endsWith(".png") ? pipe.png({ compressionLevel: 9 }) : pipe.webp({ quality: 92, alphaQuality: 100, effort: 6 })).toFile(out);
}

// 1) Logos für das Portal
await scale(p("portal", "ci-logo-2048-transparent.png"), 1024, `${OUT}/ci-logo-1024.webp`); // Login, Landingpage, Druck
await scale(p("portal", "header-horizontal.png"), 700, `${OUT}/header-700.webp`); // Navigation/Sidebar (2x für ~52px Höhe)
await scale(p("elemente", "vyron-v-original.png"), 512, `${OUT}/vyron-v-512.webp`); // Bildmarke
await scale(p("portal", "header-horizontal.png"), 560, `${OUT}/email-header-560.png`); // E-Mail-Kopf (PNG: WebP wird von vielen Mail-Programmen nicht angezeigt)
await scale(p("portal", "ci-logo-2048-transparent.png"), 600, "assets/brand/og-logo.png"); // Open-Graph-Bild (next/og kann kein WebP)

// 2) App-Icons und Favicons: unverändert aus dem Paket
for (const f of ["favicon.ico", "icon-16.png", "icon-32.png", "icon-48.png", "icon-180.png", "icon-192.png", "icon-512.png"]) {
  await copyFile(p("icons", f), `${ICONS}/${f}`);
}

// 2b) Android-„maskable“-Icons: Original-V unverändert (nur proportional verkleinert) mittig auf #080808.
// Safe-Zone laut Android/W3C: Kreis mit 40 % Radius. Das V (Seitenverhältnis 1,698:1) wird so skaliert,
// dass seine Diagonale höchstens 74 % der Kantenlänge misst (innerhalb des 80-%-Kreises, geprüft: max. ca. 37 % Radius).
async function maskable(size, out) {
  const vSrc = p("elemente", "vyron-v-original.png");
  const { width: vw, height: vh } = await sharp(vSrc).metadata();
  const diag = Math.hypot(vw, vh);
  const w = Math.round((size * 0.74 * vw) / diag);
  const v = await sharp(vSrc).resize({ width: w, kernel: "lanczos3" }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: "#080808" } })
    .composite([{ input: v, gravity: "center" }]).png({ compressionLevel: 9 }).toFile(out);
}
await maskable(192, `${ICONS}/maskable-192.png`);
await maskable(512, `${ICONS}/maskable-512.png`);

// 3) Archiv der verwendeten Quelldateien (unverändert, für spätere Exporte)
for (const [dir, f] of [
  ["portal", "ci-logo-2048-transparent.png"],
  ["portal", "header-horizontal.png"],
  ["elemente", "vyron-v-original.png"],
  ["elemente", "vyron-wortmarke-original.png"],
]) {
  await copyFile(p(dir, f), `${ARCHIVE}/${f}`);
}
await rm("assets/brand/og-mark.png", { force: true });

// 4) Startbildschirm-Icons (V + A-I-1 + by VYRON) aus der archivierten CI-Komposition
await generateAppIcons();
console.log("Branding-Paket A-I-1 by VYRON übernommen.");

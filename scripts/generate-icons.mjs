// Übernimmt das freigegebene Branding-Paket „A-I-1 by VYRON“ in das Portal.
//   pnpm icons <pfad>/AI1-by-VYRON-Logo-Paket
//
// Regeln (README des Pakets): Logos werden NICHT neu gezeichnet, umgefärbt, beschnitten oder verzerrt.
// Erlaubt und hier ausschließlich verwendet: unveränderte Kopie sowie proportionales Verkleinern
// (gleiches Seitenverhältnis, kein Trim, kein Filter) für kleinere Web-Dateien.
import sharp from "sharp";
import { copyFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";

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
console.log("Branding-Paket A-I-1 by VYRON übernommen.");

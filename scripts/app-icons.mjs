// Startbildschirm-Icons (iOS „Zum Home-Bildschirm“, PWA/Android, Push) aus der offiziellen CI-Komposition
// „V + A-I-1 + by VYRON“ (assets/brand/ai1/ci-logo-2048-transparent.png).
//   node scripts/app-icons.mjs        (läuft auch automatisch am Ende von `pnpm icons <paket>`)
//
// Regeln des Branding-Pakets: Logo unverändert, nur proportional verkleinert und mittig auf #080808 gesetzt –
// kein Neuzeichnen, Umfärben, Beschneiden oder Verzerren. Favicons (16–48 px) bleiben das reine V,
// weil der Schriftzug in dieser Größe nicht lesbar wäre.
// Neue Dateinamen (app-icon-*) statt icon-*, damit iOS/Browser keine alten Icons aus dem Cache verwenden.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const SRC = "assets/brand/ai1/ci-logo-2048-transparent.png";
const ICONS = "public/branding/icons";
const BG = "#080808";

/**
 * @param size Kantenlänge
 * @param scale Anteil der Kantenlänge für das (quadratische, transparente) CI-Logo.
 *   0.84: genug Rand, damit die V-Spitzen nicht in die abgerundeten iOS-Ecken (~22 % Radius) laufen.
 *   0.62: Android-„maskable“ – sichtbarer Inhalt (ca. 85 % des Logos) liegt dann bei max. ca. 37 % Radius,
 *         innerhalb der Safe-Zone (Kreis mit 40 % Radius).
 */
async function appIcon(size, scale, out) {
  const w = Math.round(size * scale);
  const logo = await sharp(SRC).resize({ width: w, kernel: "lanczos3" }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: logo, gravity: "center" }])
    .flatten({ background: BG }) // iOS stellt Transparenz schwarz dar – lieber exakt #080808
    .png({ compressionLevel: 9 })
    .toFile(out);
}

export async function generateAppIcons() {
  await mkdir(ICONS, { recursive: true });
  await appIcon(180, 0.84, `${ICONS}/app-icon-180.png`);
  await appIcon(192, 0.84, `${ICONS}/app-icon-192.png`);
  await appIcon(512, 0.84, `${ICONS}/app-icon-512.png`);
  await appIcon(192, 0.62, `${ICONS}/app-maskable-192.png`);
  await appIcon(512, 0.62, `${ICONS}/app-maskable-512.png`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await generateAppIcons();
  console.log("Startbildschirm-Icons erzeugt.");
}

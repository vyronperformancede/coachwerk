// iOS-App-Icon (1024 px, ohne Transparenz) und Startbild aus der offiziellen CI-Komposition.
// Ausführen im Haupt-Repo:  node mobile/scripts/ios-assets.mjs
// Gleiche Regeln wie scripts/app-icons.mjs: Logo unverändert, nur proportional verkleinert, mittig auf #080808.
import sharp from "sharp";

const SRC = "assets/brand/ai1/ci-logo-2048-transparent.png";
const BG = "#080808";
const XC = "mobile/ios/App/App/Assets.xcassets";

async function square(size, scale, out) {
  const logo = await sharp(SRC).resize({ width: Math.round(size * scale), kernel: "lanczos3" }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: BG } })
    .composite([{ input: logo, gravity: "center" }])
    .flatten({ background: BG })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(out);
}

await square(1024, 0.84, `${XC}/AppIcon.appiconset/AppIcon-512@2x.png`);
for (const n of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
  await square(2732, 0.3, `${XC}/Splash.imageset/${n}`);
}
console.log("iOS-Icon und Startbild erzeugt.");

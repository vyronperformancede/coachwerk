// Erzeugt PNG-App-Icons aus public/icons/icon.svg (bei Logo-Tausch erneut ausführen: pnpm icons)
import sharp from "sharp";
import { readFile } from "node:fs/promises";

const svg = await readFile("public/icons/icon.svg");
const out = (size, file) => sharp(svg, { density: 512 }).resize(size, size).png().toFile(`public/icons/${file}`);
await out(192, "icon-192.png");
await out(512, "icon-512.png");
await out(180, "apple-touch-icon.png");
const inner = await sharp(svg, { density: 512 }).resize(400, 400).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#080808" } })
  .composite([{ input: inner, gravity: "center" }]).png().toFile("public/icons/icon-maskable-512.png");
await sharp(svg, { density: 512 }).resize(32, 32).png().toFile("src/app/icon.png");
console.log("Icons erzeugt.");

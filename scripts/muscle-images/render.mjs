// Rendert Muskelbilder für Übungen der globalen Bibliothek.
// Aufruf: node scripts/muscle-images/render.mjs <ausgabe-dir> [slug ...]
import { readdir, readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { figureSvg, SVG_DEFS, resolveGroups, PRIMARY } from "./figure.mjs";

const LABEL = {
  chest: "Brust", back: "Rücken", shoulders: "Schultern", biceps: "Bizeps", triceps: "Trizeps", forearms: "Unterarme",
  quadriceps: "Quadrizeps", hamstrings: "Beinbeuger", glutes: "Gesäß", calves: "Waden", abs: "Bauch",
  full_body: "Ganzkörper", mobility: "Mobilität", cardio: "Ausdauer", rehab_general: "Reha (allgemein)",
};
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function loadExercises() {
  const dir = "supabase/seed-data/exercises";
  const list = [];
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".txt")).sort()) {
    for (const line of (await readFile(`${dir}/${f}`, "utf8")).split("\n")) {
      const l = line.trim();
      if (!l || l.startsWith("#")) continue;
      const [slug, de, en, primary, secondary] = l.split("|").map((x) => x.trim());
      list.push({ slug, de, en, primary, secondary: secondary ? secondary.split(",").map((s) => s.trim()) : [] });
    }
  }
  return list;
}

function cardHtml(ex, logoDataUrl) {
  const prim = resolveGroups([ex.primary]);
  const sec = resolveGroups(ex.secondary);
  const secLabels = ex.secondary.filter((g) => g !== ex.primary).map((g) => LABEL[g]);
  const fig = (view, title) => `<div class="fig"><svg viewBox="0 -4 200 436" width="380" height="828">${SVG_DEFS}${figureSvg(view, prim, sec)}</svg><div class="cap">${title}</div></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0}
  body{width:1080px;height:1350px;background:#080808;font-family:"Inter","Helvetica Neue",Arial,sans-serif;color:#f2efe6;overflow:hidden}
  .card{position:relative;width:1080px;height:1350px;padding:44px 56px;background:radial-gradient(ellipse 70% 45% at 50% 52%,rgba(207,174,90,.10),transparent 70%),#080808}
  .frame{position:absolute;inset:18px;border:1px solid rgba(207,174,90,.35);border-radius:22px;pointer-events:none}
  header{display:flex;align-items:center;justify-content:space-between;gap:24px}
  header img{height:140px;width:auto}
  .tag{font-size:17px;letter-spacing:.22em;text-transform:uppercase;color:${PRIMARY};text-align:right;line-height:1.5}
  h1{margin-top:22px;font-size:54px;font-weight:800;letter-spacing:-.01em;line-height:1.08}
  .en{margin-top:6px;font-size:22px;color:#9a968c}
  .figs{display:flex;justify-content:center;gap:40px;margin-top:6px}
  .fig{display:flex;flex-direction:column;align-items:center}
  .cap{margin-top:-6px;font-size:16px;letter-spacing:.2em;text-transform:uppercase;color:#8a867c}
  .legend{position:absolute;left:56px;right:56px;bottom:50px;display:grid;grid-template-columns:34px auto 1fr;column-gap:18px;row-gap:14px;align-items:center;padding:22px 26px;border-radius:16px;background:rgba(255,255,255,.035);border:1px solid rgba(207,174,90,.25)}
  .row{display:contents;font-size:24px}
  .k,.v{font-size:24px}
  .sw{flex:none;width:34px;height:34px;border-radius:8px}
  .k{color:#9a968c;padding-right:12px}
  .v{font-weight:700}
  </style></head><body><div class="card"><div class="frame"></div>
  <header><img src="${logoDataUrl}" alt=""><div class="tag">Muskelbeteiligung</div></header>
  <h1>${esc(ex.de)}</h1><div class="en">${esc(ex.en)}</div>
  <div class="figs">${fig("front", "Vorderansicht")}${fig("back", "Rückansicht")}</div>
  <div class="legend">
    <div class="row"><span class="sw" style="background:${PRIMARY}"></span><span class="k">Primär</span><span class="v">${esc(LABEL[ex.primary])}</span></div>
    <div class="row"><svg class="sw" viewBox="0 0 34 34">${SVG_DEFS}<rect width="34" height="34" rx="8" fill="url(#cw-sec)"/></svg><span class="k">Sekundär / Hilfsmuskel</span><span class="v">${secLabels.length ? esc(secLabels.join(", ")) : "–"}</span></div>
  </div></div></body></html>`;
}

const [outDir, ...only] = process.argv.slice(2);
if (!outDir) throw new Error("Ausgabeverzeichnis fehlt");
await mkdir(outDir, { recursive: true });
const logo = await readFile("assets/brand/ai1/header-horizontal.png");
const logoDataUrl = `data:image/png;base64,${logo.toString("base64")}`;
let exercises = await loadExercises();
if (only.length) exercises = exercises.filter((e) => only.includes(e.slug));
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
for (const ex of exercises) {
  await page.setContent(cardHtml(ex, logoDataUrl), { waitUntil: "load" });
  await page.screenshot({ path: path.join(outDir, `${ex.slug}.png`) });
}
await browser.close();
console.log(`${exercises.length} Bilder erzeugt`);

// Erzeugt ein fiktives Speisekarten-Foto je Sprache (.tmp/menu/menu-<sprache>.jpg) für Hilfe-Screenshots und Funktionsvideos.
// Nur lokal; keine echte Gaststätte. Start: node scripts/help/menu-demo-image.mjs
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { MENU_DISHES, MENU_SECTIONS, MENU_TITLE } from "../../tests/e2e/support/menu-demo.mjs";

mkdirSync(".tmp/menu", { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
for (const l of ["de", "en", "tr"]) {
  const row = (d) => `<div class="row"><span class="n">${d.name[l]}</span><span class="dots"></span><span class="p">${d.price}</span></div>`;
  const mains = MENU_DISHES.filter((_, i) => [0, 1, 2, 6, 7, 8].includes(i)).map(row).join("");
  const bowls = MENU_DISHES.filter((_, i) => [3, 4, 5].includes(i)).map(row).join("");
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1.5 });
  await page.setContent(`<!doctype html><html><head><style>
    body{margin:0;background:radial-gradient(circle at 30% 20%,#6b5a48,#2c241c);height:1200px;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif}
    .card{width:700px;padding:56px 60px;background:linear-gradient(160deg,#fbf6ea,#efe5cf);box-shadow:0 30px 60px rgba(0,0,0,.55);transform:rotate(-1.6deg);color:#2b2118}
    h1{text-align:center;font-size:46px;letter-spacing:3px;margin:0 0 6px;font-variant:small-caps}
    .sub{text-align:center;font-style:italic;color:#7a6650;margin-bottom:34px}
    h2{font-size:22px;letter-spacing:4px;text-transform:uppercase;border-bottom:1px solid #b9a581;padding-bottom:6px;margin:28px 0 14px;color:#6b4f2c}
    .row{display:flex;align-items:baseline;gap:8px;margin:13px 0;font-size:21px;line-height:1.3}
    .n{max-width:470px}.dots{flex:1;border-bottom:2px dotted #b9a581;transform:translateY(-5px)}.p{white-space:nowrap;font-weight:bold}
  </style></head><body><div class="card"><h1>${MENU_TITLE[l]}</h1><div class="sub">· · ·</div>
    <h2>${MENU_SECTIONS[l][0]}</h2>${mains}<h2>${MENU_SECTIONS[l][1]}</h2>${bowls}</div></body></html>`);
  await page.screenshot({ path: `.tmp/menu/menu-${l}.jpg`, type: "jpeg", quality: 88 });
  await page.close();
}
await browser.close();
console.log("Speisekarten-Fotos in .tmp/menu/");

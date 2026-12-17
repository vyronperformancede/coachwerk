// Erzeugt ein fiktives Kühlschrank-Foto (.tmp/fridge/fridge.jpg) für Hilfe-Screenshots und Funktionsvideos.
// Nur lokal, gezeichnet (keine echte Wohnung). Start: node scripts/help/fridge-demo-image.mjs
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

mkdirSync(".tmp/fridge", { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1.5 });
const shelf = (items) => `<div class="shelf">${items.map(([e, s]) => `<span style="font-size:${s}px">${e}</span>`).join("")}</div>`;
await page.setContent(`<!doctype html><html><head><style>
  body{margin:0;height:1200px;background:#2a2622;display:flex;align-items:center;justify-content:center;font-family:'Noto Color Emoji',sans-serif}
  .fridge{width:740px;height:1100px;border-radius:26px;background:linear-gradient(180deg,#fdfdfb,#e9ecee);box-shadow:inset 0 0 60px rgba(120,150,170,.35),0 30px 60px rgba(0,0,0,.6);
    padding:40px 34px;box-sizing:border-box;display:flex;flex-direction:column;gap:0;position:relative}
  .light{position:absolute;top:0;left:50%;width:300px;height:160px;transform:translateX(-50%);background:radial-gradient(ellipse at top,rgba(255,250,220,.9),transparent 70%)}
  .shelf{flex:1;display:flex;align-items:flex-end;justify-content:space-around;border-bottom:10px solid rgba(190,215,230,.9);padding:0 10px 6px;filter:drop-shadow(0 6px 6px rgba(0,0,0,.25))}
  .drawer{height:200px;margin-top:18px;border-radius:14px;background:rgba(200,225,235,.55);border:3px solid rgba(170,200,215,.9);display:flex;align-items:center;justify-content:space-around}
</style></head><body><div class="fridge"><div class="light"></div>
  ${shelf([["🥚", 96], ["🥚", 96], ["🧀", 110], ["🍋", 92]])}
  ${shelf([["🍗", 130], ["🥛", 120], ["🥣", 104]])}
  ${shelf([["🍅", 98], ["🍅", 98], ["🫑", 112], ["🥦", 120]])}
  <div class="drawer"><span style="font-size:120px">🥬</span><span style="font-size:110px">🥦</span><span style="font-size:96px">🫑</span></div>
</div></body></html>`);
await page.screenshot({ path: ".tmp/fridge/fridge.jpg", type: "jpeg", quality: 88 });
await browser.close();
console.log("Kühlschrank-Foto in .tmp/fridge/");

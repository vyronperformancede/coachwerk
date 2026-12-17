#!/usr/bin/env node
// Bildschirmaufnahmen für die Funktionsvideos der Startseite (lokal, fiktive Daten).
//
//   Voraussetzungen wie beim Hilfe-Center (scripts/help/README.md): pnpm demo:seed, node scripts/help/seed-help.mjs,
//   pnpm build && pnpm start.
//   DEMO_PASSWORD=… node scripts/videos/record.mjs [--only=coach-clients,self-habits] [--locales=de]
//
// Ergebnis: .tmp/videos/rec/<sprache>/<clip>.mp4 (echte Abläufe in der App, per CDP-Screencast aufgenommen).
// Danach rendert scripts/videos/compose.py die fertigen Clips.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { CLIPS } from "./clips.mjs";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const BASE = process.env.HELP_BASE_URL ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) { console.error("Nur gegen eine lokale App."); process.exit(1); }
const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
const DEMO_PASSWORD = process.env.DEMO_PASSWORD;
if (!DEMO_PASSWORD) { console.error("DEMO_PASSWORD (Ausgabe von pnpm demo:seed) fehlt."); process.exit(1); }
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3).split(",");
const only = arg("only");
const LOCALES = arg("locales") ?? ["de", "en", "tr"];

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const lena = (await admin.from("clients").select("id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
const space = (await admin.from("community_spaces").select("id").eq("organization_id", cfg.demoOrg).eq("name", "Alle Kunden").maybeSingle()).data;
const checkin = (await admin.from("checkins").select("id").eq("client_id", lena.id).eq("status", "submitted").limit(1).maybeSingle()).data;
const fill = (p) => p.replaceAll("{client}", lena.id).replace("{space}", space?.id ?? "").replace("{checkin}", checkin?.id ?? "");

// Trainings-Demotexte (Planname, Woche, Tage, Einheiten) in der Sprache des Clips, damit z. B. türkische Videos
// keine deutschen Plannamen zeigen. Übungsnamen kommen ohnehin aus der Bibliothek (name_de/name_en/name_tr).
const DEMO_TRAINING_TEXTS = [
  { table: "workout_programs", col: "name", t: { de: "Ganzkörper 3× pro Woche", en: "Full body 3× per week", tr: "Haftada 3× tüm vücut" } },
  { table: "workout_programs", col: "description", t: { de: "Demo-Plan mit Grundübungen.", en: "Demo plan with compound lifts.", tr: "Temel egzersizlerle demo plan." } },
  { table: "workout_programs", col: "goal", t: { de: "Kraft", en: "Strength", tr: "Güç" } },
  { table: "workout_weeks", col: "label", t: { de: "Grundwoche", en: "Base week", tr: "Temel hafta" } },
  ...["A", "B", "C"].map((x) => ({ table: "workout_days", col: "name", t: { de: `Tag ${x}`, en: `Day ${x}`, tr: `${x} Günü` } })),
  ...["A", "B", "C"].map((x) => ({ table: "workout_sessions", col: "title", t: { de: `Tag ${x}`, en: `Day ${x}`, tr: `${x} Günü` } })),
  { table: "workout_sessions", col: "title", t: { de: "Ziehen & Drücken", en: "Pull & Push", tr: "Çekiş & İtiş" } },
  { table: "workout_sessions", col: "title", t: { de: "Oberkörper & Beine", en: "Upper body & legs", tr: "Üst vücut & bacak" } },
];
const selfOrg = (await admin.from("clients").select("organization_id").eq("email", cfg.self.email).maybeSingle()).data?.organization_id;
async function localizeDemoTraining(locale) {
  for (const { table, col, t } of DEMO_TRAINING_TEXTS) {
    const { error } = await admin.from(table).update({ [col]: t[locale] ?? t.de }).in(col, Object.values(t))
      .in("organization_id", [cfg.demoOrg, ...(selfOrg ? [selfOrg] : [])]);
    if (error) console.warn(`Demotext ${table}.${col}: ${error.message}`);
  }
}

const ACCOUNTS = {
  coach: { email: "coach@demo.coachwerk.invalid", password: DEMO_PASSWORD },
  self: { email: cfg.self.email, password: cfg.password },
  // Kundin der Demo (Lena) mit Ernährungsplan vom Coach
  client: { email: "kundin1@demo.coachwerk.invalid", password: DEMO_PASSWORD },
};
const DEVICES = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 },
};
const host = new URL(BASE).hostname;

// Sichtbarer Zeiger (Desktop) bzw. Tipp-Kreis (Mobil); wird in jede Seite eingefügt
const POINTER = `(() => {
  const mk = () => {
    if (document.getElementById("__cur") || !document.body) return;
    const c = document.createElement("div"); c.id = "__cur";
    const mobile = matchMedia("(pointer: coarse)").matches;
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", width: mobile ? "44px" : "26px", height: mobile ? "44px" : "26px",
      margin: mobile ? "-22px 0 0 -22px" : "-13px 0 0 -13px", borderRadius: "50%", border: "2px solid #CFAE5A",
      background: "rgba(207,174,90,.28)", boxShadow: "0 0 18px rgba(207,174,90,.55)", zIndex: "2147483647", pointerEvents: "none",
      opacity: mobile ? "0" : "1", transition: "transform .7s cubic-bezier(.2,.7,.2,1), opacity .2s",
      transform: "translate(" + (window.__curX ?? innerWidth * 0.6) + "px," + (window.__curY ?? innerHeight * 0.55) + "px)" });
    document.body.appendChild(c);
  };
  window.__curMove = (x, y) => { mk(); window.__curX = x; window.__curY = y; const c = document.getElementById("__cur");
    c.style.transform = "translate(" + x + "px," + y + "px)"; };
  window.__curTap = () => { const c = document.getElementById("__cur"); if (!c) return;
    c.animate([{ boxShadow: "0 0 0 0 rgba(207,174,90,.8)", opacity: 1 }, { boxShadow: "0 0 0 22px rgba(207,174,90,0)", opacity: 1 }], { duration: 450 }); };
  window.__curShow = (v) => { mk(); const c = document.getElementById("__cur"); c.style.opacity = v ? "1" : "0"; };
  document.addEventListener("DOMContentLoaded", mk);
})();`;

async function login(ctx, as) {
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(ACCOUNTS[as].email);
  await page.getByLabel("Passwort").fill(ACCOUNTS[as].password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
  await page.close();
}

async function settle(page) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.waitForTimeout(500);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Weiches Scrollen im Fenster (oder im ersten scrollbaren Container). */
async function smoothScroll(page, dy, ms) {
  await page.evaluate(async ([dy, ms]) => {
    const start = scrollY; const t0 = performance.now();
    await new Promise((res) => { const step = (now) => { const k = Math.min(1, (now - t0) / ms); const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      scrollTo(0, start + dy * e); if (k < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  }, [dy, ms]);
}

async function pointAt(page, loc, mobile) {
  await loc.scrollIntoViewIfNeeded();
  const box = await loc.boundingBox();
  if (!box) throw new Error("Element nicht sichtbar");
  const x = box.x + Math.min(box.width / 2, 120), y = box.y + box.height / 2;
  if (mobile) { await page.evaluate(([x, y]) => { window.__curMove(x, y); }, [x, y]); await page.evaluate(() => window.__curShow(true)); await sleep(250); }
  else { await page.evaluate(([x, y]) => window.__curMove(x, y), [x, y]); await sleep(800); }
  return { x, y };
}

async function runStep(page, step, mobile, locale) {
  if (step.wait) return sleep(step.wait);
  if (step.eval) return page.evaluate(step.eval);
  if (step.scroll) return smoothScroll(page, step.scroll, step.ms ?? 1600);
  if (step.go) { await page.goto(fill(step.go)); await settle(page); return; }
  if (step.run) { await step.run(page); await settle(page); return; }
  // Weich zu einem Element scrollen (oberer Rand mit etwas Abstand)
  if (step.scrollTo) {
    const dy = await page.locator(fill(step.scrollTo)).first().evaluate((el) => el.getBoundingClientRect().top - 90);
    return smoothScroll(page, dy, step.ms ?? 1800);
  }
  const loc = typeof step.target === "string" ? page.locator(fill(step.target)).first() : page.getByRole(step.target.role, { name: step.target.name, exact: false }).first();
  if (step.tap || step.hover) {
    await pointAt(page, loc, mobile);
    if (step.hover) return sleep(400);
    await page.evaluate(() => window.__curTap());
    await sleep(180);
    // Knopf öffnet die Dateiauswahl (z. B. Foto aus der Mediathek): Datei je Sprache übergeben
    if (step.files) { const [chooser] = await Promise.all([page.waitForEvent("filechooser"), loc.click()]); await chooser.setFiles(step.files(locale)); }
    else await loc.click();
    if (mobile) setTimeout(() => page.evaluate(() => window.__curShow(false)).catch(() => {}), 500);
    if (step.nav) { await page.waitForURL((u) => u.pathname !== fill(step.from), { timeout: 15_000 }).catch(() => {}); await settle(page); }
    return;
  }
  if (step.type) {
    await pointAt(page, loc, mobile);
    await loc.click();
    // Suchbegriff je Sprache: { de: "Hafer", en: "oat", tr: "yulaf" }
    await loc.pressSequentially(typeof step.type === "string" ? step.type : step.type[locale] ?? step.type.de, { delay: 110 });
  }
}

async function record(page, clip, out, locale) {
  const mobile = clip.device === "mobile";
  const cdp = await page.context().newCDPSession(page);
  const dir = `${out}.frames`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const frames = [];
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const f = `${dir}/${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(f, Buffer.from(data, "base64"));
    frames.push({ f, t: metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  const vp = DEVICES[clip.device];
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: Math.round(vp.viewport.width * vp.deviceScaleFactor), maxHeight: Math.round(vp.viewport.height * vp.deviceScaleFactor) });
  const t0 = Date.now() / 1000;
  await sleep(700);
  for (const step of clip.steps) await runStep(page, step, mobile, locale);
  await sleep(1200);
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await sleep(200);
  if (!frames.length) throw new Error("keine Frames");
  // Standbilder bis zum nächsten Frame halten; letzter Frame bis zum Ende
  const lines = ["ffconcat version 1.0"];
  frames.forEach((fr, i) => {
    const start = i === 0 ? t0 : fr.t;
    const end = i + 1 < frames.length ? frames[i + 1].t : t1;
    lines.push(`file '${fr.f.split("/").pop()}'`, `duration ${Math.max(0.001, end - start).toFixed(4)}`);
  });
  lines.push(`file '${frames.at(-1).f.split("/").pop()}'`);
  writeFileSync(`${dir}/list.txt`, lines.join("\n"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`,
    "-vf", "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", out]);
  rmSync(dir, { recursive: true, force: true });
}

const groups = new Map();
for (const c of CLIPS) if (!only || only.includes(c.id)) {
  // Fake-Kamera je Clip: camera: "<name>" → .tmp/videos/demo/<name>.y4m (z. B. KI-Formcheck), sonst Posen-Hilfe-Bild
  const cam = typeof c.camera === "string" ? `.tmp/videos/demo/${c.camera}.y4m` : ".tmp/videos/demo/pose-camera.y4m";
  const k = `${c.as}|${c.device}|${cam}`;
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(c);
}
for (const [k, list] of groups) {
  const [as, device, cam] = k.split("|");
  // Der Screencast liefert nur mit erzwungenem Skalierungsfaktor Bilder in voller Geräteauflösung
  const browser = await chromium.launch({ ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
    args: [`--force-device-scale-factor=${DEVICES[device].deviceScaleFactor}`,
      // Kamera für die Posen-Hilfe: fiktives Bild aus scripts/videos/demo-media.py statt echter Kamera
      "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
      ...(existsSync(cam) ? [`--use-file-for-fake-video-capture=${cam}`] : [])] });
  const ctx = await browser.newContext({ ...DEVICES[device], baseURL: BASE, permissions: ["camera"] });
  await ctx.addInitScript(POINTER);
  await ctx.addCookies([{ name: "cw_locale", value: "de", domain: host, path: "/" }, { name: "cw_theme", value: "dark", domain: host, path: "/" }]);
  await login(ctx, as);
  for (const locale of LOCALES) {
    await localizeDemoTraining(locale);
    await ctx.addCookies([{ name: "cw_locale", value: locale, domain: host, path: "/" }]);
    mkdirSync(`.tmp/videos/rec/${locale}`, { recursive: true });
    for (const clip of list) {
      if (clip.prepare) await clip.prepare(locale);
      const start = typeof clip.start === "function" ? fill(await clip.start(locale)) : fill(clip.start);
      const page = await ctx.newPage();
      if (clip.setup) await clip.setup(page);
      // Optionales Seiten-Skript je Clip (z. B. simulierte Spracheingabe), läuft vor dem App-Code
      if (clip.init) await page.addInitScript(clip.init, locale);
      await page.goto(start);
      await settle(page);
      const out = `.tmp/videos/rec/${locale}/${clip.id}.mp4`;
      try { await record(page, clip, out, locale); console.log(`✓ ${out}`); }
      catch (e) { console.error(`✗ ${out}: ${e.message}`); }
      await page.close();
      // Aufräumen nach dem Clip (z. B. Coach-Branding entfernen, damit andere Clips das Produktdesign zeigen)
      if (clip.cleanup) await clip.cleanup(locale);
    }
  }
  await ctx.close();
  await browser.close();
}

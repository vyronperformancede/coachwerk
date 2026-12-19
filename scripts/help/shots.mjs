#!/usr/bin/env node
// Screenshots und PDFs für das Hilfe-Center (lokal, fiktive Daten).
//
//   pnpm demo:seed && node scripts/help/seed-help.mjs     Daten anlegen (nur lokal)
//   pnpm build && pnpm start                               App lokal starten
//   DEMO_PASSWORD=… node scripts/help/shots.mjs            Screenshots (public/hilfe/<sprache>/<slug>.webp) + PDFs
//   DEMO_PASSWORD=… node scripts/help/shots.mjs --pdf      nur PDFs (assets/help-pdf/<bereich>-<sprache>.pdf)
//   … --only=<slug,slug>                                   nur bestimmte Screenshots
//   … --locales=<de,en,tr>                                 nur bestimmte Sprachen
//
// Die Artikel und ihre Screenshot-Seiten stehen in src/content/help/registry.ts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { berlinDay, localizeNutrition, selfClient } from "./nutrition-demo.mjs";
import { localizeSupplements } from "./nutrition-goals-demo.mjs";
import { localizeRunning, seedRunning } from "./running-demo.mjs";
import { prepareMenuScan } from "./menu-scan-demo.mjs";
import { prepareFridgeRecipe } from "./fridge-recipe-demo.mjs";
import { prepareAiPlan } from "./ai-plan-demo.mjs";
import { localizeCircuits, seedCircuitProgram, seedCircuitSessions, seedOwnCircuit } from "./circuit-demo.mjs";
import { localizeChurnRadar, seedChurnRadar } from "./churn-radar-demo.mjs";
import { seedRevenue } from "./revenue-demo.mjs";
import { seedForecast } from "./forecast-demo.mjs";
import { seedLeadQuiz } from "./lead-quiz-demo.mjs";
import { seedCoachGrowth } from "./coach-growth-demo.mjs";
import { seedSTraining } from "./s-training-demo.mjs";
import { seedSNutrition } from "./s-nutrition-demo.mjs";
import { seedDevices, seedFamilyLinks } from "./s-all-demo.mjs";
import { seedCoachS3 } from "./coach-s3-demo.mjs";
import { clearSubstitutions, seedSubstitution } from "./substitution-demo.mjs";
import { localizeChallenges, seedTeamChallenge } from "./challenge-demo.mjs";
import { localizeCycle, seedCycle } from "./cycle-demo.mjs";
import { localizeDemoTraining } from "./training-demo.mjs";
import { seedRecovery } from "./recovery-demo.mjs";
import { localizeShopping, seedShoppingPlan } from "./shopping-demo.mjs";
import { localizeSocialPost, seedSocialPost } from "./social-post-demo.mjs";
import { prepareChatReply } from "./chat-reply-demo.mjs";
import { prepareVoiceCheckin, VOICE_IDS } from "./voice-checkin-demo.mjs";
import { clearAppBranding, seedAppBranding } from "./app-branding-demo.mjs";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const BASE = process.env.HELP_BASE_URL ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) { console.error("Nur gegen eine lokale App."); process.exit(1); }
const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
const DEMO_PASSWORD = process.env.DEMO_PASSWORD;
if (!DEMO_PASSWORD) { console.error("DEMO_PASSWORD (Ausgabe von pnpm demo:seed) fehlt."); process.exit(1); }
const pdfOnly = process.argv.includes("--pdf");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const LOCALES = process.argv.find((a) => a.startsWith("--locales="))?.slice(10).split(",") ?? ["de", "en", "tr"];

// Registry ohne TypeScript-Build lesen: Einträge per Regex aus der Quelldatei
const src = readFileSync("src/content/help/registry.ts", "utf8");
const articles = [...src.matchAll(/\{ slug: "([^"]+)", area: "([^"]+)", group: "[^"]+"(?:, shot: (mobile|desktop)\("([^"]+)", "([^"]+)"(?:, "([^"]+)")?(?:, (\d+))?\))?/g)]
  .map(([, slug, area, device, as, path, focus, wait]) => ({ slug, area, shot: device ? { device, as, path, focus, wait: wait ? Number(wait) : undefined } : null }));

function base32(s) { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of s.replace(/=+$/, "").toUpperCase()) bits += a.indexOf(c).toString(2).padStart(5, "0"); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); }
function totp(secret) { const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac("sha1", base32(secret)).update(ctr).digest(); const o = h[h.length - 1] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0"); }

// Platzhalter in Pfaden (IDs aus der lokalen Demo)
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const demoOrg = cfg.demoOrg;
const lena = (await admin.from("clients").select("id").eq("organization_id", demoOrg).eq("first_name", "Lena").single()).data;
const program = (await admin.from("workout_programs").select("id").eq("organization_id", demoOrg).or("description.is.null,description.neq.demo:circuits").order("created_at").limit(1).single()).data;
const lenaProgram = (await admin.from("program_assignments").select("program_id").eq("client_id", lena.id).in("status", ["active", "scheduled"]).limit(1).maybeSingle()).data;
const compareIds = ((await admin.from("clients").select("id").eq("organization_id", demoOrg).eq("status", "active").order("created_at").limit(3)).data ?? []).map((c) => c.id);
const compareQuery = [lena.id, ...compareIds.filter((id) => id !== lena.id)].slice(0, 3).map((id) => `ids=${id}`).join("&");
const checkin = (await admin.from("checkins").select("id").eq("client_id", lena.id).eq("status", "submitted").limit(1).single()).data;
const nplan = (await admin.from("nutrition_plans").select("id").eq("organization_id", demoOrg).or("description.is.null,description.neq.demo:shopping").order("created_at").limit(1).single()).data;
const jana = await selfClient(admin, cfg.self.email);
// Runde 4 Alle: zusätzliche angemeldete Geräte (Handy, Büro-PC) bei Jana und beim Demo-Coach
const janaUser = (await admin.from("clients").select("user_id").eq("id", jana.id).single()).data.user_id;
await seedDevices(admin, { email: cfg.self.email, password: cfg.password });
if (DEMO_PASSWORD) await seedDevices(admin, { email: "coach@demo.coachwerk.invalid", password: DEMO_PASSWORD });
const space = (await admin.from("community_spaces").select("id").eq("organization_id", demoOrg).eq("name", "Alle Kunden").maybeSingle()).data;
const squat = (await admin.from("exercises").select("id").is("organization_id", null).eq("slug", "back-squat").single()).data;
// Lauftraining: Halbmarathon-Plan + Läufe (Jana selbst, Lena vom Coach), falls noch nicht vorhanden
const coachUserId = (await admin.from("organization_members").select("user_id").eq("organization_id", demoOrg).eq("role", "owner").limit(1).single()).data.user_id;
for (const [c, planBy] of [[jana, null], [lena, coachUserId]]) {
  const row = (await admin.from("clients").select("id, organization_id, user_id").eq("id", c.id).single()).data;
  if (!(await admin.from("running_plans").select("id").eq("client_id", row.id).maybeSingle()).data) {
    await seedRunning(admin, { org: row.organization_id, clientId: row.id, userId: row.user_id, planBy: planBy ?? row.user_id });
  }
}
// Einkaufsliste: Ernährungsplan mit Mahlzeiten und Rezept für Lena
const shoppingPlan = await seedShoppingPlan(admin, { org: demoOrg, coachUserId, clientId: lena.id, day: berlinDay });
// Zirkeltraining: Zirkel-Plan (Entwurf) für den Coach, Zirkel-Ergebnisse für Lena und Jana
const circuitProgram = await seedCircuitProgram(admin, { org: demoOrg, coachUserId });
await seedChurnRadar(admin, { org: demoOrg });
await seedRevenue(admin, { org: demoOrg });
const quizLead = await seedLeadQuiz(admin, { org: demoOrg });
for (const c of [jana, lena]) {
  const row = (await admin.from("clients").select("id, organization_id").eq("id", c.id).single()).data;
  await seedCircuitSessions(admin, { org: row.organization_id, clientId: row.id });
}
{
  const row = (await admin.from("clients").select("id, organization_id, user_id").eq("id", jana.id).single()).data;
  await seedOwnCircuit(admin, { org: row.organization_id, clientId: row.id, userId: row.user_id });
}
// Zyklusbasiertes Training: Jana (eigene Anpassung) und Lena (Freigabe an den Demo-Coach)
for (const [c, share] of [[jana, false], [lena, true]]) {
  const row = (await admin.from("clients").select("id, organization_id").eq("id", c.id).single()).data;
  const member = share ? (await admin.from("organization_members").select("id").eq("organization_id", row.organization_id).eq("user_id", coachUserId).single()).data.id : null;
  await seedCycle(admin, { org: row.organization_id, clientId: row.id, shareWithMember: member });
}
// Erholungsampel: 3 Wochen Werte, heute rot (Jana selbst, Lena mit Freigabe an den Demo-Coach)
for (const [c, share] of [[jana, false], [lena, true]]) {
  const row = (await admin.from("clients").select("id, organization_id").eq("id", c.id).single()).data;
  const member = share ? (await admin.from("organization_members").select("id").eq("organization_id", row.organization_id).eq("user_id", coachUserId).single()).data.id : null;
  await seedRecovery(admin, { org: row.organization_id, clientId: row.id, shareWithMember: member });
}
// Team-Challenge mit zwei Teams und Schritten der letzten Tage
const teamChallenge = await seedTeamChallenge(admin, { org: demoOrg, coachUserId });
// Erfolgspost: Freigabe von Lena mit fiktiven Vorher/Nachher-Bildern und Gewichtsverlauf
await seedSocialPost(admin, { org: demoOrg });
// nach dem Erfolgspost-Beispiel (nutzt Lenas Gewichtsverlauf)
await seedForecast(admin, { jana, lena });
const janaRun = (await admin.from("activities").select("id").eq("client_id", jana.id).eq("source", "gpx").eq("run_kind", "long").order("performed_on", { ascending: false }).limit(1).single()).data;
// KI-Antwortvorschläge: Lenas Chat (Freischaltung + Nachrichten je Aufnahmesprache, siehe unten)
const chatLena = await prepareChatReply(admin, { org: demoOrg });
const fill = (p) => p.replace("{voiceCheckin}", VOICE_IDS.submitted).replace("{chatLena}", chatLena).replace("{quizLead}", quizLead).replace("{teamChallenge}", teamChallenge).replace("{shoppingPlan}", shoppingPlan).replace("{circuitProgram}", circuitProgram).replace("{janaRun}", janaRun.id).replace("{squat}", squat.id).replace("{space}", space?.id ?? "").replace("{compare}", compareQuery).replace("{cycleClient}", lena.id).replace("{client}", lena.id).replace("{lenaProgram}", lenaProgram?.program_id ?? program.id).replace("{program}", program.id).replace("{checkin}", checkin.id).replace("{nutritionPlan}", nplan.id);

const ACCOUNTS = {
  coach: { email: "coach@demo.coachwerk.invalid", password: DEMO_PASSWORD },
  client: { email: "kundin1@demo.coachwerk.invalid", password: DEMO_PASSWORD },
  self: { email: cfg.self.email, password: cfg.password },
  admin: { email: cfg.admin.email, password: cfg.password, secret: cfg.admin.secret },
};
const DEVICES = {
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

// Fiktives Kamerabild für den KI-Formcheck (Gliederpuppe, python3 scripts/videos/formcheck-media.py)
const FAKE_CAMERA = ".tmp/videos/demo/formcheck-squat-side.y4m";
const browser = await chromium.launch({ ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...(existsSync(FAKE_CAMERA) ? [`--use-file-for-fake-video-capture=${FAKE_CAMERA}`] : [])] });
const host = new URL(BASE).hostname;
async function context(as, device, extraCookies = []) {
  const ctx = await browser.newContext({ ...DEVICES[device], baseURL: BASE, reducedMotion: "reduce", permissions: ["camera"] });
  await ctx.addCookies([{ name: "cw_locale", value: "de", domain: host, path: "/" }, ...extraCookies.map((c) => ({ ...c, domain: host, path: "/" }))]);
  if (as !== "guest") {
    const acc = ACCOUNTS[as];
    const page = await ctx.newPage();
    await page.goto("/login");
    await page.getByLabel("E-Mail-Adresse").fill(acc.email);
    await page.getByLabel("Passwort").fill(acc.password);
    await page.getByRole("button", { name: "Anmelden", exact: true }).click();
    if (acc.secret) {
      await page.getByLabel("Bestätigungscode").fill(totp(acc.secret));
      await page.getByRole("button", { name: "Bestätigen" }).click();
    }
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
    await page.close();
  }
  return ctx;
}
const setLocale = (ctx, locale, theme = "dark") => ctx.addCookies([{ name: "cw_locale", value: locale, domain: host, path: "/" }, { name: "cw_theme", value: theme, domain: host, path: "/" }]);

async function settle(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(async () => { await document.fonts.ready; document.querySelectorAll("img[loading=lazy]").forEach((i) => { i.loading = "eager"; }); await Promise.all([...document.images].map((i) => i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))); });
  await page.waitForTimeout(400);
}

if (!pdfOnly) {
  const groups = new Map();
  for (const a of articles) if (a.shot && (!only || only.includes(a.slug))) {
    const k = `${a.shot.as}|${a.shot.device}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(a);
  }
  for (const [k, list] of groups) {
    const [as, device] = k.split("|");
    const ctx = await context(as, device);
    const page = await ctx.newPage();
    for (const locale of LOCALES) {
      await setLocale(ctx, locale);
      await localizeNutrition(admin, jana.id, locale);
      await localizeSupplements(admin, locale);
      await localizeRunning(admin, locale);
      await localizeCircuits(admin, locale);
      await localizeChurnRadar(admin, demoOrg, locale);
      await seedLeadQuiz(admin, { org: demoOrg, locale });
      await localizeChallenges(admin, locale);
      await localizeCycle(admin, locale);
      await localizeDemoTraining(admin, { demoOrg, selfEmail: cfg.self.email }, locale);
      await localizeShopping(admin, { org: demoOrg, clientId: lena.id, locale });
      await localizeSocialPost(admin, { org: demoOrg, locale });
      await seedCoachGrowth(admin, { org: demoOrg, locale });
      // Runde 4 Training: Deload-Vorschlag, Trainingszeiten, Joker-Gewohnheit bei Lena (ohne eingesetzten Joker)
      await admin.from("streak_jokers").delete().eq("client_id", lena.id);
      await seedSTraining(admin, { org: demoOrg, clientId: lena.id, locale });
      // Runde 4 Ernährung: importierte Rezepte, Protein-Preise, Trainingszeiten bei Jana
      await seedSNutrition(admin, { org: jana.organization_id, clientId: jana.id, locale });
      await seedFamilyLinks(admin, { org: jana.organization_id, clientId: jana.id, userId: janaUser, locale });
      // Runde 4 Coach: Zufriedenheits-Puls und Bewertungs-Anfragen
      await seedCoachS3(admin, { org: demoOrg, locale, lenaId: lena.id });
      // Speisekarten-Scanner: Schalter, Freischaltung, heutige Einträge in der Aufnahmesprache (Foto: node scripts/help/menu-demo-image.mjs)
      if (list.some((a) => a.shot.focus === "scan:menu")) await prepareMenuScan(admin, { email: cfg.self.email, demoOrg, locale });
      // Kühlschrank-Rezept: wie oben (Foto: node scripts/help/fridge-demo-image.mjs)
      if (list.some((a) => a.shot.focus === "scan:fridge")) await prepareFridgeRecipe(admin, { email: cfg.self.email, demoOrg, locale });
      // KI-Planentwurf: Schalter, Freischaltung, Anamnese und Einwilligung der Demo-Kundin in der Aufnahmesprache
      if (list.some((a) => a.shot.focus === "scan:aiplan")) await prepareAiPlan(admin, { demoOrg, locale });
      // KI-Antwortvorschläge: Lenas Chat in der Aufnahmesprache (Vorschläge vom lokalen KI-Ersatz)
      if (list.some((a) => a.shot.path.includes("{chatLena}"))) await prepareChatReply(admin, { org: demoOrg, locale });
      // Check-in per Sprache: eingereichter Check-in mit Zusammenfassung in der Aufnahmesprache
      if (list.some((a) => a.shot.path.includes("{voiceCheckin}"))) await prepareVoiceCheckin(admin, { org: demoOrg, locale });
      mkdirSync(`public/hilfe/${locale}`, { recursive: true });
      for (const a of list) {
        // Gleiche Adresse mit #anker würde nur springen statt neu zu laden (Sprachwechsel ginge verloren)
        if (a.shot.path.includes("#")) await page.goto("about:blank");
        // Coach-Branding nur für den eigenen Artikel (sonst zeigen alle Kunden-App-Bilder das fiktive Branding)
        const branded = a.slug === "kunden-app-branding";
        if (branded) await seedAppBranding(admin, { org: demoOrg });
        // Urlaubsvertretung nur für den eigenen Artikel (sonst erscheint der Hinweis in anderen Chat-Bildern)
        if (a.slug === "urlaubsvertretung") await seedSubstitution(admin, { org: demoOrg, locale });
        await page.goto(fill(a.shot.path));
        await settle(page);
        // Pfad mit #anker: Abschnitt an den oberen Rand scrollen (z. B. Übungsvideo weiter unten auf der Seite)
        const hash = a.shot.path.split("#")[1];
        if (hash) { await page.locator(`#${hash}`).evaluate((e) => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(400); }
        // focus "click:<Selektor>": Element anklicken (z. B. „?“ im Menü), sonst nur in die Bildmitte scrollen
        // focus "scan:menu": fiktive Speisekarte hochladen, auswerten lassen (lokaler KI-Ersatz) und das Ergebnis zeigen
        if (a.shot.focus === "scan:menu") {
          await page.locator('[data-testid="menu-photo-input"]').setInputFiles(`.tmp/menu/menu-${locale}.jpg`);
          await page.locator('[data-testid="menu-scan-submit"]').click();
          await page.locator('[data-testid="menu-results"]').waitFor({ timeout: 60_000 });
          await page.locator('[data-testid="menu-target"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
          await page.evaluate(() => scrollBy(0, -76));
          await page.waitForTimeout(400);
        } else if (a.shot.focus === "scan:fridge") {
          // fiktiven Kühlschrank hochladen, Rezepte vom lokalen KI-Ersatz holen und das erste Rezept zeigen
          await page.locator('[data-testid="fridge-photo-input"]').setInputFiles(".tmp/fridge/fridge.jpg");
          await page.locator('[data-testid="fridge-submit"]').click();
          await page.locator('[data-testid="fridge-results"]').waitFor({ timeout: 60_000 });
          await page.waitForTimeout(800);
          await page.locator('[data-testid="fridge-target"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
          await page.evaluate(() => scrollBy(0, -76));
          await page.waitForTimeout(400);
        } else if (a.shot.focus === "scan:aiplan") {
          // Entwurf vom lokalen KI-Ersatz erstellen lassen und den Prüfschritt zeigen
          await page.locator('[data-testid="ai-plan"] button[type=submit]').click();
          await page.locator('[data-testid="ai-plan-training"]').waitFor({ timeout: 60_000 });
          await page.locator('[data-testid="ai-plan-draft"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
          await page.evaluate(() => scrollBy(0, -24));
          await page.waitForTimeout(400);
        } else if (a.shot.focus?.startsWith("click:")) { await page.locator(a.shot.focus.slice(6)).first().click(); await page.waitForTimeout(a.shot.wait ?? 500); }
        else if (a.shot.focus) { await page.locator(a.shot.focus).first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); }
        const png = await page.screenshot({ animations: "disabled", caret: "hide" });
        const out = `public/hilfe/${locale}/${a.slug}.webp`;
        writeFileSync(out, await sharp(png).webp({ quality: device === "mobile" ? 72 : 78 }).toBuffer());
        console.log(`✓ ${out}`);
        if (branded) await clearAppBranding(admin, demoOrg);
        if (a.slug === "urlaubsvertretung") await clearSubstitutions(admin, { org: demoOrg });
      }
    }
    await ctx.close();
  }
}

// PDFs: Druckvorlage /hilfe-druck/<bereich> im hellen Design
mkdirSync("assets/help-pdf", { recursive: true });
for (const area of ["selbst-tracker", "coach", "admin"]) {
  const ctx = await context(area === "admin" ? "admin" : "guest", "desktop");
  const page = await ctx.newPage();
  for (const locale of LOCALES) {
    await setLocale(ctx, locale, "light");
    await page.goto(`/hilfe-druck/${area}`);
    await settle(page);
    await page.emulateMedia({ media: "print" });
    const out = `assets/help-pdf/${area}-${locale}.pdf`;
    await page.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true });
    console.log(`✓ ${out}`);
  }
  await ctx.close();
}
await browser.close();

import { createHash } from "node:crypto";
// Abläufe der Funktionsvideos. Ziele werden über href/Attribute gewählt, damit dieselben Schritte in jeder Sprache laufen.
// id = <weg>-<funktion>; die Funktion entspricht den Karten der Startseite (marketing.features / marketing.featuresSelf).
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { berlinDay, localizeNutrition, resetTodayBreakfast, seedNutrition, selfClient } from "../help/nutrition-demo.mjs";
import { localizeSupplements, seedNutritionGoals } from "../help/nutrition-goals-demo.mjs";
import { seedInsights } from "../help/insights-demo.mjs";
import { seedCompass } from "../help/compass-demo.mjs";
import { seedEveryday } from "../help/everyday-demo.mjs";
import { seedEverydayMore } from "../help/everyday-more-demo.mjs";
import { seedTogether } from "../help/together-demo.mjs";
import { seedGymTools } from "../help/gym-tools-demo.mjs";
import { seedSTraining } from "../help/s-training-demo.mjs";
import { seedSNutrition } from "../help/s-nutrition-demo.mjs";
import { seedDevices, seedFamilyDemoLink, seedFamilyLinks } from "../help/s-all-demo.mjs";
import { seedCoachS3 } from "../help/coach-s3-demo.mjs";
import { prepareSelfWishes } from "../help/admin-growth-demo.mjs";
import { seedNutriTools } from "../help/nutri-tools-demo.mjs";
import { DUEL_CODES, seedNutriExtra } from "../help/nutri-extra-demo.mjs";
import { seedHabitPlans } from "../help/habit-plans-demo.mjs";
import { seedRunning } from "../help/running-demo.mjs";
import { prepareMenuScan } from "../help/menu-scan-demo.mjs";
import { prepareFridgeRecipe } from "../help/fridge-recipe-demo.mjs";
import { localizeCircuits, seedOwnCircuit, seedCircuitProgram, seedCircuitSessions } from "../help/circuit-demo.mjs";
import { seedChurnRadar } from "../help/churn-radar-demo.mjs";
import { seedCoachInsights } from "../help/coach-insights-demo.mjs";
import { seedRevenue } from "../help/revenue-demo.mjs";
import { seedForecast } from "../help/forecast-demo.mjs";
import { seedLeadQuiz } from "../help/lead-quiz-demo.mjs";
import { clearSubstitutions, ensureColleague } from "../help/substitution-demo.mjs";
import { prepareAiPlan } from "../help/ai-plan-demo.mjs";
import { localizeChallenges, seedTeamChallenge } from "../help/challenge-demo.mjs";
import { localizeCycle, seedCycle, seedCyclePlan } from "../help/cycle-demo.mjs";
import { seedRecovery } from "../help/recovery-demo.mjs";
import { localizeShopping, seedShoppingPlan } from "../help/shopping-demo.mjs";
import { seedSocialPost } from "../help/social-post-demo.mjs";
import { seedWeekRecap } from "../help/week-recap-demo.mjs";
import { prepareChatReply } from "../help/chat-reply-demo.mjs";
import { seedCoachTools } from "../help/coach-tools-demo.mjs";
import { seedCoachGrowth } from "../help/coach-growth-demo.mjs";
import { prepareVoiceCheckin, VOICE_IDS } from "../help/voice-checkin-demo.mjs";
import { clearAppBranding, resetAppBrandingFields, seedAppBranding } from "../help/app-branding-demo.mjs";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

/** Heutige Gewohnheits-Einträge des Selbst-Trackers löschen, damit jede Sprache denselben Ablauf zeigt (nur lokal). */
async function resetHabits() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const users = (await sb.auth.admin.listUsers()).data.users;
  const uid = users.find((u) => u.email === cfg.self.email)?.id;
  const client = (await sb.from("clients").select("id").eq("user_id", uid).single()).data;
  await sb.from("habit_logs").delete().eq("client_id", client.id).eq("log_date", new Date().toISOString().slice(0, 10));
}

/** Lauftraining: Halbmarathon-Plan und Läufe neu anlegen (Selbst-Trackerin bzw. Lena mit Plan vom Coach), Wettkampfname je Sprache. */
async function prepareRunning(locale, who) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  let client;
  let planBy = null;
  if (who === "self") {
    const uid = (await sb.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === cfg.self.email)?.id;
    client = (await sb.from("clients").select("id, organization_id, user_id").eq("user_id", uid).single()).data;
  } else {
    client = (await sb.from("clients").select("id, organization_id, user_id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
    planBy = (await sb.from("organization_members").select("user_id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single()).data.user_id;
  }
  await seedRunning(sb, { org: client.organization_id, clientId: client.id, userId: client.user_id, planBy: planBy ?? client.user_id, locale });
}

/**
 * Zirkeltraining: Zirkel-Plan (Entwurf) des Coaches auf „klassisch“ zurücksetzen, Zirkel-Ergebnisse für Lena und die
 * Selbst-Trackerin anlegen, Namen je Sprache; offene Trainings der Selbst-Trackerin schließen. Gibt die Programm-ID zurück.
 */
/** Team-Challenge (Schritte, zwei Teams) neu anlegen, Namen je Sprache. Gibt die Challenge-ID zurück. */
async function prepareChallenge(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const coachUserId = (await sb.from("organization_members").select("user_id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single()).data.user_id;
  const id = await seedTeamChallenge(sb, { org: cfg.demoOrg, coachUserId });
  await localizeChallenges(sb, locale);
  return id;
}

async function prepareCircuits(locale, who) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const coachUserId = (await sb.from("organization_members").select("user_id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single()).data.user_id;
  const pid = await seedCircuitProgram(sb, { org: cfg.demoOrg, coachUserId });
  const versions = (await sb.from("workout_program_versions").select("id").eq("program_id", pid)).data.map((v) => v.id);
  const weeks = (await sb.from("workout_weeks").select("id").in("version_id", versions)).data.map((w) => w.id);
  await sb.from("workout_days").update({ circuits: [{ key: "A", mode: "circuit", rounds: 3, rest_exercise_s: 15, rest_round_s: 90, time_cap_s: null, interval_s: null }] }).in("week_id", weeks);
  const uid = (await sb.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === cfg.self.email)?.id;
  const self = (await sb.from("clients").select("id, organization_id").eq("user_id", uid).single()).data;
  const lena = (await sb.from("clients").select("id, organization_id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
  for (const c of [self, lena]) await seedCircuitSessions(sb, { org: c.organization_id, clientId: c.id });
  if (who === "self") await sb.from("workout_sessions").delete().eq("client_id", self.id).in("status", ["in_progress", "paused"]);
  await seedOwnCircuit(sb, { org: self.organization_id, clientId: self.id, userId: uid, locale });
  await localizeCircuits(sb, locale);
  return pid;
}

/** Abbruch-Radar: Kunden mit Warnsignalen neu anlegen, Toms Sprache = Aufnahmesprache (nur lokal). */
async function prepareChurnRadar(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await seedChurnRadar(sb, { org: cfg.demoOrg, locale });
}

/** Coach-Einblicke, Klienten-Zwillinge, Zielvertrag und Ergebnis-Siegel (nur lokal). */
async function prepareCoachInsights(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: owner } = await sb.from("organization_members").select("user_id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single();
  await seedCoachInsights(sb, { demoOrg: cfg.demoOrg, coachUserId: owner.user_id, locale });
}

/** Coach-Werkzeuge: Fragen, Gedächtnis, Antwortzeit und Planversion 2 für Lena in Aufnahmesprache. */
let lenaProgramId = null;
async function prepareCoachTools(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: owner } = await sb.from("organization_members").select("user_id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single();
  const { data: lena } = await sb.from("clients").select("id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single();
  await seedCoachTools(sb, { org: cfg.demoOrg, clientId: lena.id, coachUserId: owner.user_id, today: new Date().toISOString().slice(0, 10), locale });
  lenaProgramId = (await sb.from("program_assignments").select("program_id").eq("client_id", lena.id).in("status", ["active", "scheduled"]).limit(1).maybeSingle()).data?.program_id ?? null;
}

/** Schnellmodus, Vergleich, Tipp-Karten: Vergleichs-Auswahl aus aktiven Demo-Kunden (Lena zuerst). */
let compareQuery = "";
/** Runde 4 Coach: Puls-Antworten, Bewertungs-Anfragen und offene Frage bei Lena in der Aufnahmesprache (nur lokal). */
async function prepareCoachS3(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: lena } = await sb.from("clients").select("id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single();
  await seedCoachS3(sb, { org: cfg.demoOrg, locale, lenaId: lena.id });
}

async function prepareCoachSpeed() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: lena } = await sb.from("clients").select("id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single();
  const { data: others } = await sb.from("clients").select("id").eq("organization_id", cfg.demoOrg).eq("status", "active").neq("id", lena.id).order("created_at").limit(3);
  compareQuery = [lena.id, ...(others ?? []).map((c) => c.id)].map((id) => `ids=${id}`).join("&");
}

/** Warteliste, Kunden werben Kunden, Erfolgs-Galerie: Beispieldaten in der Aufnahmesprache. */
async function prepareCoachGrowth(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await seedCoachGrowth(sb, { org: cfg.demoOrg, locale });
}

/** Umsatz-Cockpit: Abbruch-Radar-Kunden plus Pakete, Verträge und 12 Monate Zahlungen (nur lokal). */
async function prepareRevenue(locale) {
  await prepareChurnRadar(locale);
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await seedRevenue(sb, { org: cfg.demoOrg });
}

/** Ziel-Prognose: Gewichtsziele und Verläufe für Jana (im Plan) und Lena (hinter dem Plan), nur lokal. */
async function prepareForecast() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = svc();
  await seedSocialPost(sb, { org: cfg.demoOrg });
  const lena = (await sb.from("clients").select("id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
  await seedForecast(sb, { jana: await selfClient(sb, cfg.self.email), lena });
}

/** Was-wäre-wenn-Regler weich auf einen Anteil (0–1) seiner Spanne schieben, mit eingeblendetem Zeiger. */
const slideForecast = (to, ms = 1800) => async (page) => {
  await page.evaluate(async ([to, ms]) => {
    const el = document.querySelector('[data-testid="forecast-slider"]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    const min = Number(el.min), max = Number(el.max), step = Number(el.step);
    const from = Number(el.value), target = min + (max - min) * to;
    const n = Math.max(8, Math.round(ms / 50));
    window.__curShow?.(true);
    for (let i = 1; i <= n; i++) {
      const raw = from + ((target - from) * i) / n;
      set.call(el, String(Math.round(raw / step) * step));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      const r = el.getBoundingClientRect();
      window.__curMove?.(r.left + (r.width * (Number(el.value) - min)) / (max - min), r.top + r.height / 2);
      await new Promise((res) => setTimeout(res, ms / n));
    }
  }, [to, ms]);
};

/** Urlaubsvertretung: Kollegin „Mara Klein“ im Demo-Team, keine bestehenden Vertretungen/Hinweise (nur lokal). */
async function prepareSubstitution() {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: org } = await sb.from("organizations").select("id").eq("slug", "demo-coaching").single();
  await ensureColleague(sb, { org: org.id });
  await clearSubstitutions(sb, { org: org.id });
}

/** Lead-Quiz: Website veröffentlichen, Quiz an, Quiz-Interessenten neu (Texte in Aufnahmesprache), nur lokal. */
async function prepareLeadQuiz(locale) {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: org } = await sb.from("organizations").select("id").eq("slug", "demo-coaching").single();
  await sb.from("leads").delete().eq("organization_id", org.id).eq("source", "quiz");
  await seedLeadQuiz(sb, { org: org.id, locale });
}

/** Erfolgspost: Freigabe von Lena mit fiktiven Vorher/Nachher-Bildern und Zitat in der Aufnahmesprache (lokal). */
async function prepareSocialPost(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await seedSocialPost(sb, { org: cfg.demoOrg, locale });
}

/** KI-Planentwurf: Freischaltung, Anamnese und Einwilligung für Lena; Entwurf kommt vom lokalen KI-Ersatz (fake-anthropic). */
async function prepareAiPlanClip(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await prepareAiPlan(sb, { demoOrg: cfg.demoOrg, locale });
}

/** KI-Antwortvorschläge: Lenas Chat in der Aufnahmesprache, Funktion freigeschaltet (Vorschläge vom lokalen KI-Ersatz). */
async function startChatReply(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  return `/app/nachrichten/${await prepareChatReply(sb, { org: cfg.demoOrg, locale })}`;
}

/** Coach-Branding: Logo, Icon und Domain (wartet auf DNS) vorbereiten; Name und Farbe trägt der Clip selbst ein. */
const brandingAdmin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
async function prepareAppBranding() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = brandingAdmin();
  await seedAppBranding(sb, { org: cfg.demoOrg });
  await resetAppBrandingFields(sb, cfg.demoOrg);
}
async function cleanupAppBranding() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  await clearAppBranding(brandingAdmin(), cfg.demoOrg);
}

/** Zyklusbasiertes Training: Zyklusdaten mit Anpassung für Jana (selbst) und Lena (Freigabe an den Demo-Coach), lokal. */
async function prepareCycle(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const uid = (await sb.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === cfg.self.email)?.id;
  const self = (await sb.from("clients").select("id, organization_id").eq("user_id", uid).single()).data;
  const lena = (await sb.from("clients").select("id, organization_id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
  const owner = (await sb.from("organization_members").select("id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single()).data;
  await seedCycle(sb, { org: self.organization_id, clientId: self.id });
  await seedCyclePlan(sb, { org: self.organization_id, clientId: self.id, userId: uid, locale });
  await sb.from("workout_sessions").delete().eq("client_id", self.id).in("status", ["in_progress", "paused"]);
  await seedCycle(sb, { org: lena.organization_id, clientId: lena.id, shareWithMember: owner.id });
  await localizeCycle(sb, locale);
}

/** Erholungsampel: 3 Wochen Werte, heute rot, für Jana (mit Plan) und Lena (Freigabe an den Demo-Coach), lokal. Zyklus-Karten aus. */
async function prepareRecovery(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const uid = (await sb.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === cfg.self.email)?.id;
  const self = (await sb.from("clients").select("id, organization_id").eq("user_id", uid).single()).data;
  const lena = (await sb.from("clients").select("id, organization_id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
  const owner = (await sb.from("organization_members").select("id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single()).data;
  await sb.from("feature_flags").update({ enabled: false }).eq("key", "module.cycle_tracking");
  await seedRecovery(sb, { org: self.organization_id, clientId: self.id });
  await seedCyclePlan(sb, { org: self.organization_id, clientId: self.id, userId: uid, locale });
  await sb.from("workout_sessions").delete().eq("client_id", self.id).in("status", ["in_progress", "paused"]);
  await seedRecovery(sb, { org: lena.organization_id, clientId: lena.id, shareWithMember: owner.id });
}

/** Passkeys des Selbst-Trackers entfernen, damit jede Sprache mit leerer Liste beginnt (nur lokal). */
async function resetPasskeys() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const uid = (await sb.auth.admin.listUsers()).data.users.find((u) => u.email === cfg.self.email)?.id;
  const { data } = await sb.auth.admin.passkey.listPasskeys({ userId: uid });
  for (const p of data ?? []) await sb.auth.admin.passkey.deletePasskey({ userId: uid, passkeyId: p.id });
}

/** Virtueller Authenticator (bestätigt wie Face ID sofort); Autofill aus, damit der Tipp auf die Schaltfläche zu sehen ist. */
async function passkeyDevice(page) {
  const cdp = await page.context().newCDPSession(page);
  // Gerätename in der Liste wie auf einem iPhone („iPhone · Safari“)
  await cdp.send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true,
    hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.addInitScript(() => {
    Object.defineProperty(window.PublicKeyCredential, "isConditionalMediationAvailable", { value: async () => false });
    localStorage.setItem("cw_install_dismissed", "1"); // kein Installationshinweis wegen iPhone-Kennung
  });
}

/** Diktat im Demo-Team auf „nur auf dem Gerät“ stellen (nur lokal). */
async function prepareDictation() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await sb.from("organization_ai_settings").upsert({ organization_id: cfg.demoOrg, dictation_mode: "local" }, { onConflict: "organization_id" });
}

/**
 * Simulierte Spracheingabe für das stumme Video: ersetzt die Spracherkennung des Browsers durch eine Attrappe,
 * die einen festen Beispielsatz Wort für Wort „erkennt“. Läuft nur im Aufnahme-Browser.
 */
function fakeSpeech(locale) {
  const TEXT = {
    de: "Starke Woche, Lena! Deine Kniebeugen sehen sauber aus. Nächste Woche steigern wir um zweieinhalb Kilo.",
    en: "Strong week, Lena! Your squats look clean. Next week we add two and a half kilos.",
    tr: "Harika bir hafta, Lena! Squat tekniğin temiz görünüyor. Gelecek hafta iki buçuk kilo ekliyoruz.",
  }[locale] ?? "";
  class FakeRecognition {
    static available() { return Promise.resolve("available"); }
    static install() { return Promise.resolve(true); }
    start() {
      const words = TEXT.split(" "); let i = 0;
      const ev = (t, fin) => { const r = [{ transcript: t }]; r.isFinal = fin; return { resultIndex: 0, results: [r] }; };
      this.timer = setInterval(() => {
        i++;
        if (i <= words.length) this.onresult?.(ev(words.slice(0, i).join(" "), false));
        else { clearInterval(this.timer); this.onresult?.(ev(TEXT, true)); setTimeout(() => this.onend?.(), 400); }
      }, 230);
    }
    stop() { clearInterval(this.timer); this.onend?.(); }
    abort() { this.stop(); }
  }
  // Datenschutzhinweis in jeder Sprache zeigen
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("aio.dictation")) localStorage.removeItem(k); } catch {}
  // Die App fragt die Erkennung auf dem Gerät nur in offiziellen Chrome-/Edge-Builds ab
  Object.defineProperty(navigator, "userAgentData", { get: () => ({ brands: [{ brand: "Google Chrome", version: "158" }], mobile: false, platform: "Linux" }) });
  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
}

/** Sprach-Check-in: gefälschte Spracherkennung „spricht“ den fiktiven Check-in von Lena (nur im Aufnahme-Browser). */
function fakeVoiceSpeech(locale) {
  const TEXT = ({"de":"Also, heute morgen 82,4 Kilo. Training lief gut, alle vier Einheiten geschafft, würde sagen neun von zehn. Ernährung so sieben, am Samstag war Geburtstag, da gab's Kuchen. Geschlafen hab ich im Schnitt sieben Stunden, Qualität mittel, so sechs. Energie war gut, acht. Stress eher hoch wegen Arbeit, sieben. Schritte ungefähr neuntausend am Tag. Das linke Knie zwickt bei Ausfallschritten ein bisschen. Nächste Woche bin ich Mittwoch und Donnerstag auf Dienstreise.","en":"So, 82.4 kilos this morning. Training went well, got all four sessions in, I'd say nine out of ten. Nutrition about seven, Saturday was a birthday so there was cake. Slept seven hours on average, quality so-so, about six. Energy was good, eight. Stress fairly high because of work, seven. Around nine thousand steps a day. My left knee twinges a bit on lunges. Next week I'm on a business trip Wednesday and Thursday.","tr":"Bu sabah 82,4 kilo. Antrenman iyi geçti, dört antrenmanın hepsini yaptım, ondan dokuz diyebilirim. Beslenme yedi gibi, cumartesi doğum günü vardı, pasta yedik. Ortalama yedi saat uyudum, kalite orta, altı gibi. Enerji iyiydi, sekiz. İş yüzünden stres biraz yüksek, yedi. Günde yaklaşık dokuz bin adım. Hamle hareketlerinde sol dizim biraz sızlıyor. Gelecek hafta çarşamba ve perşembe iş seyahatindeyim."})[locale] ?? "";
  class FakeRecognition {
    static available() { return Promise.resolve("available"); }
    static install() { return Promise.resolve(true); }
    start() {
      const words = TEXT.split(" "); let i = 0;
      const ev = (t, fin) => { const r = [{ transcript: t }]; r.isFinal = fin; return { resultIndex: 0, results: [r] }; };
      this.timer = setInterval(() => {
        i++;
        if (i <= words.length) this.onresult?.(ev(words.slice(0, i).join(" "), false));
        else { clearInterval(this.timer); this.onresult?.(ev(TEXT, true)); setTimeout(() => this.onend?.(), 400); }
      }, 110);
    }
    stop() { clearInterval(this.timer); this.onend?.(); }
    abort() { this.stop(); }
  }
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("aio.dictation")) localStorage.removeItem(k); } catch {}
  Object.defineProperty(navigator, "userAgentData", { get: () => ({ brands: [{ brand: "Google Chrome", version: "158" }], mobile: true, platform: "Android" }) });
  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
}
async function startVoiceCheckin(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await prepareVoiceCheckin(sb, { org: cfg.demoOrg, locale });
  return `/kunde/check-ins/${VOICE_IDS.open}`;
}

/** Demo-Website mit online buchbaren Paketen in der Sprache des Clips (nur lokal; Stripe-Konto ist ein Platzhalter). */
const BOOKING_TEXTS = {
  de: [["Online-Coaching Premium", "Individueller Trainings- und Ernährungsplan, wöchentlicher Check-in und Chat-Support.", ["Individueller Trainingsplan", "Ernährungsplan", "Wöchentlicher Check-in", "Chat-Support"]],
       ["Technik-Check", "Videoanalyse von drei Übungen mit schriftlichem Feedback.", ["Videoanalyse", "Schriftliches Feedback"]],
       "Stärker werden mit Plan", "Ich begleite dich online zu mehr Kraft und einer besseren Ernährung – mit klarem Plan und wöchentlichem Feedback."],
  en: [["Online Coaching Premium", "Personal training and nutrition plan, weekly check-in and chat support.", ["Personal training plan", "Nutrition plan", "Weekly check-in", "Chat support"]],
       ["Technique check", "Video analysis of three exercises with written feedback.", ["Video analysis", "Written feedback"]],
       "Get stronger with a plan", "I coach you online to more strength and better nutrition – with a clear plan and weekly feedback."],
  tr: [["Online Koçluk Premium", "Kişisel antrenman ve beslenme planı, haftalık check-in ve sohbet desteği.", ["Kişisel antrenman planı", "Beslenme planı", "Haftalık check-in", "Sohbet desteği"]],
       ["Teknik kontrol", "Üç egzersizin video analizi ve yazılı geri bildirim.", ["Video analizi", "Yazılı geri bildirim"]],
       "Planla güçlen", "Seni çevrimiçi olarak daha fazla güce ve daha iyi beslenmeye taşıyorum – net bir plan ve haftalık geri bildirimle."],
};
async function prepareBooking(locale = "de") {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: org } = await sb.from("organizations").select("id").eq("slug", "demo-coaching").single();
  const [p1, p2, headline, about] = BOOKING_TEXTS[locale] ?? BOOKING_TEXTS.de;
  const ids = ["5eaea3ed-0000-4000-8000-00000000b001", "5eaea3ed-0000-4000-8000-00000000b002"];
  await sb.from("organization_entitlement_overrides").upsert({ organization_id: org.id, extra_features: ["payments"] });
  await sb.from("payment_accounts").upsert({ organization_id: org.id, stripe_account_id: "acct_DemoVideoLocal", charges_enabled: true, details_submitted: true });
  await sb.from("coaching_packages").upsert([
    { id: ids[0], organization_id: org.id, name: p1[0], description: p1[1], services: p1[2], price_cents: 14900, billing: "monthly", duration_months: 3, min_term_months: 3, notice_days: 30, auto_renew: false, online_booking: true },
    { id: ids[1], organization_id: org.id, name: p2[0], description: p2[1], services: p2[2], price_cents: 4900, billing: "one_time", duration_months: null, min_term_months: 0, notice_days: 0, auto_renew: false, online_booking: true },
  ]);
  await sb.from("coach_sites").upsert({ organization_id: org.id, headline, about, package_ids: ids, imprint: "Demo Coaching\nMusterstraße 1\n10115 Berlin", published: true, formats: ["online"] });
}

/** Tagesform der letzten 13 Tage für den Selbst-Tracker (heute leer, damit der Clip antippt) – nur lokal. */
const DAILY_PATTERN = [[4, 3, 4], [3, 3, 2], [4, 4, 4], [5, 4, 4], [3, 2, 3], [4, 3, 4], [4, 4, 5], [5, 5, 4], [3, 3, 3], [4, 4, 3], [4, 5, 4], [5, 4, 5], [4, 4, 4]];
async function seedDaily(sb, clientId, orgId, pattern) {
  const today = berlinDay();
  await sb.from("daily_checks").delete().eq("client_id", clientId);
  const rows = pattern.map(([mood, energy, sleep], i) => {
    const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - (pattern.length - i));
    return { organization_id: orgId, client_id: clientId, log_date: d.toISOString().slice(0, 10), mood, energy, sleep };
  });
  await sb.from("daily_checks").insert(rows);
}
async function prepareDaily() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  const { data: c } = await sb.from("clients").select("organization_id").eq("id", me.id).single();
  await seedDaily(sb, me.id, c.organization_id, DAILY_PATTERN);
}

/** Kunden binden (Coach): Tagesform von Lena mit drei schlechten Tagen, veröffentlichte Erfolgsgeschichten in der Clip-Sprache – nur lokal. */
const STORIES = {
  de: ["Nach 12 Wochen schaffe ich zum ersten Mal Klimmzüge und gehe mit viel mehr Energie durch den Tag.", "Die wöchentlichen Check-ins halten mich dran. Ich trainiere jetzt regelmäßig und fühle mich deutlich fitter.", "Endlich ein Plan, der zu meinem Alltag passt – ohne Verbote und mit echtem Fortschritt."],
  en: ["After 12 weeks I can do pull-ups for the first time and have much more energy during the day.", "The weekly check-ins keep me on track. I now train regularly and feel much fitter.", "Finally a plan that fits my everyday life – no bans and real progress."],
  tr: ["12 hafta sonra ilk kez barfiks çekebiliyorum ve gün boyu çok daha enerjiğim.", "Haftalık check-in'ler beni motive ediyor. Artık düzenli antrenman yapıyorum ve kendimi çok daha fit hissediyorum.", "Sonunda günlük hayatıma uyan bir plan – yasaklar olmadan ve gerçek ilerlemeyle."],
};
export async function prepareLoyalty(locale = "de") {
  await prepareBooking(locale);
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: org } = await sb.from("organizations").select("id").eq("slug", "demo-coaching").single();
  const { data: clients } = await sb.from("clients").select("id, first_name, last_name, user_id").eq("organization_id", org.id).not("user_id", "is", null).order("first_name").limit(4);
  const lena = clients.find((c) => c.first_name === "Lena") ?? clients[0];
  await seedDaily(sb, lena.id, org.id, [[4, 4, 4], [4, 3, 4], [5, 4, 4], [4, 4, 3], [3, 3, 3], [4, 4, 4], [3, 3, 2], [4, 3, 3], [3, 3, 3], [2, 2, 2], [2, 3, 2], [1, 2, 2], [2, 2, 3], [2, 2, 2]].slice(1));
  const others = clients.filter((c) => c.id !== lena.id).slice(0, 3);
  const now = Date.now();
  await sb.from("client_testimonials").delete().eq("organization_id", org.id);
  await sb.from("client_testimonials").insert(others.map((c, i) => ({
    organization_id: org.id, client_id: c.id, status: i < 2 ? "published" : "pending", body: STORIES[locale]?.[i] ?? STORIES.de[i],
    name_mode: "first_initial", display_name: `${c.first_name} ${c.last_name?.[0] ?? ""}.`.replace(" .", ""),
    consent_at: new Date(now - (i + 1) * 864e5).toISOString(), submitted_at: new Date(now - (i + 1) * 864e5).toISOString(),
    requested_at: new Date(now - (i + 3) * 864e5).toISOString(), published_at: i < 2 ? new Date(now - i * 864e5).toISOString() : null,
  })));
  await sb.from("clients").update({ birth_date: "1994-06-18" }).eq("id", lena.id);
}

/** Ernährungstagebuch: Frühstück von heute leeren und Lebensmittelnamen auf die Aufnahmesprache umstellen (nur lokal). */
async function prepareWeekRecap() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await seedWeekRecap(sb, { email: cfg.self.email });
}

async function resetNutrition(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await resetTodayBreakfast(sb, me.id, berlinDay());
  await localizeNutrition(sb, me.id, locale);
}

/** Tracking-Pause von Jana entfernen (nur lokal), damit das Formular gezeigt wird. */
async function clearPause({ bank = false } = {}) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await sb.from("client_nutrition_settings").update({ pause_from: null, pause_until: null, pause_mode: null, ...(bank ? { bank_boost: [null, null, null, null, null, null, null] } : {}) }).eq("client_id", me.id);
}

/** Einblicke-Beispieldaten der Selbst-Trackerin (Plateau, Kleidungs-Ziel, fällige Zeitkapsel) neu anlegen (nur lokal). */
async function prepareInsights(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await seedInsights(sb, { org: me.organization_id, clientId: me.id, locale, plateau: true });
}

/** Wenn-Dann-Pläne und Kette der Selbst-Trackerin in der Sprache anlegen, heutige Häkchen leeren (nur lokal). */
async function prepareHabitPlans(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await seedHabitPlans(sb, { org: me.organization_id, clientId: me.id, locale });
}

/** Trainings-Kompass-Beispieldaten der Selbst-Trackerin neu anlegen (nur lokal). */
async function prepareCompass(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await seedCompass(sb, { org: me.organization_id, clientId: me.id, locale });
}

/** Alltag-Beispieldaten der Selbst-Trackerin neu anlegen (nur lokal). */
async function prepareEveryday(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await seedEveryday(sb, { org: me.organization_id, clientId: me.id, locale });
}

/** Haltungs-Checks und Fortschrittsfotos der Selbst-Trackerin neu anlegen (nur lokal). */
async function prepareEverydayMore() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  const { data: row } = await sb.from("clients").select("user_id").eq("id", me.id).single();
  await seedEverydayMore(sb, { org: me.organization_id, clientId: me.id, userId: row.user_id });
}

/** Wunschliste der Selbst-Trackerin in der Aufnahmesprache (nur lokal). */
/** Offene Geräte-Anmeldung mit festem Code für das Video (nur lokal). */
async function prepareDeviceSwitch() {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  await sb.from("device_login_requests").delete().eq("code", "HANDY234");
  const secret = createHash("sha256").update(`video-${Date.now()}`).digest("hex");
  await sb.rpc("device_login_start", { p_code: "HANDY234", p_secret_hash: secret, p_agent: "Safari · iPhone" });
}

async function prepareWishes(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  const { data: row } = await sb.from("clients").select("user_id").eq("id", me.id).single();
  await prepareSelfWishes(sb, { selfUserId: row.user_id, domain: "help.coachwerk.invalid", locale });
}

/** Liga, Trainingspartner und Steckbrief-Preis der Selbst-Trackerin neu anlegen (nur lokal). */
async function prepareTogether(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  const { data: row } = await sb.from("clients").select("user_id").eq("id", me.id).single();
  await seedTogether(sb, { org: me.organization_id, clientId: me.id, userId: row.user_id, url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, password: cfg.password, domain: "help.coachwerk.invalid", locale });
}

/** Ernährungs-Werkzeuge: Vorrat, Heißhunger-Einträge und Rezept der Selbst-Trackerin neu anlegen (nur lokal). */
async function prepareNutriTools(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await localizeNutrition(sb, me.id, locale);
  await seedNutriTools(sb, { org: me.organization_id, clientId: me.id, locale });
}

/** Produkt-Duell, Koffein-Uhr, Protein-Verteilung: Produkte und Koffein-Einträge der Selbst-Trackerin neu anlegen (nur lokal). */
async function startNutriExtra(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await localizeNutrition(sb, me.id, locale);
  await seedNutriExtra(sb, { org: me.organization_id, clientId: me.id, locale });
  return `/kunde/ernaehrung/duell?a=${DUEL_CODES.a}&b=${DUEL_CODES.b}`;
}

/** Offene Trainings der Kundin Lena löschen (nur lokal), damit die Startoptionen frisch beginnen. */
/** Runde 4 Training: Deload-Vorschlag, Trainingszeiten und Joker-Gewohnheit bei Kundin Lena (nur lokal). */
/** Runde 4 Alle: Familien-Links und zusätzliche Geräte der Selbst-Trackerin, fester Video-Link für die öffentliche Seite. */
let familyPath = "/";
async function prepareSAll(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = svc();
  const jana = await selfClient(sb, cfg.self.email);
  const userId = (await sb.from("clients").select("user_id").eq("id", jana.id).single()).data.user_id;
  await seedFamilyLinks(sb, { org: jana.organization_id, clientId: jana.id, userId, locale });
  familyPath = await seedFamilyDemoLink(sb, { org: jana.organization_id, clientId: jana.id, userId, locale });
  await seedDevices(sb, { email: cfg.self.email, password: cfg.password });
}

async function prepareSTraining(locale) {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const lena = await selfClient(sb, "kundin1@demo.coachwerk.invalid");
  await sb.from("workout_sessions").delete().eq("client_id", lena.id).in("status", ["in_progress", "paused"]);
  await sb.from("streak_jokers").delete().eq("client_id", lena.id);
  await seedSTraining(sb, { org: lena.organization_id, clientId: lena.id, locale });
}

/** Runde 4 Ernährung: Rezepte, Protein-Preise, Trainingszeiten bei Selbst-Trackerin Jana; Etikett-Lebensmittel von früheren Aufnahmen löschen (nur lokal). */
async function prepareSNutrition(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await sb.from("foods").delete().eq("owner_client_id", me.id).in("name", ["Skyr Natur", "Plain skyr", "Sade skyr"]);
  await seedSNutrition(sb, { org: me.organization_id, clientId: me.id, locale });
}

async function clearOpenSessions() {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const lena = await selfClient(sb, "kundin1@demo.coachwerk.invalid");
  await sb.from("workout_sessions").delete().eq("client_id", lena.id).in("status", ["in_progress", "paused"]);
}

/** Kundin Lena (Plan vom Coach): einmalig eine Woche Tagebuch anlegen, Frühstück/Snack von heute leeren (nur lokal). */
async function resetClientNutrition(locale) {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const lena = await selfClient(sb, "kundin1@demo.coachwerk.invalid");
  const { count } = await sb.from("nutrition_logs").select("id", { count: "exact", head: true }).eq("client_id", lena.id).lt("log_date", berlinDay());
  if (!count) {
    const uid = (await sb.from("clients").select("user_id").eq("id", lena.id).single()).data.user_id;
    await seedNutrition(sb, { org: lena.organization_id, clientId: lena.id, userId: uid });
  }
  await resetTodayBreakfast(sb, lena.id, berlinDay());
  await localizeNutrition(sb, lena.id, locale);
}

/** Abzeichen des Selbst-Trackers zurücksetzen: Beim Öffnen der Startseite werden sie neu freigeschaltet und als „Neu“ gezeigt (nur lokal). */
async function resetAchievements() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const users = (await sb.auth.admin.listUsers()).data.users;
  const uid = users.find((u) => u.email === cfg.self.email)?.id;
  const client = (await sb.from("clients").select("id").eq("user_id", uid).single()).data;
  await sb.from("client_achievements").delete().eq("client_id", client.id);
}

// ---- Trainings-Werkzeuge (Demo-Medien aus scripts/videos/demo-media.py) ----
const svc = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const libId = async (sb, slug) => (await sb.from("exercises").select("id").is("organization_id", null).eq("slug", slug).single()).data.id;
const DEMO_MEDIA = ".tmp/videos/demo";
const TITLES = { de: "Unterkörper", en: "Lower body", tr: "Alt vücut" };

/** Eigenes Übungsvideo + Alternativen der Demo-Organisation für die Kniebeuge; liefert die Startseite des Clips. */
async function prepareExerciseVideo() {
  const sb = svc();
  const { data: org } = await sb.from("organizations").select("id").eq("slug", "demo-coaching").single();
  const squat = await libId(sb, "back-squat");
  const old = (await sb.from("exercise_media").select("id, storage_path").eq("organization_id", org.id).eq("exercise_id", squat).eq("kind", "video")).data ?? [];
  if (old.length) {
    await sb.storage.from("exercise-videos").remove(old.map((m) => m.storage_path));
    await sb.from("exercise_media").delete().in("id", old.map((m) => m.id));
  }
  const body = readFileSync(`${DEMO_MEDIA}/kniebeuge.mp4`);
  const id = crypto.randomUUID();
  const path = `${org.id}/${squat}/${id}.mp4`;
  await sb.storage.from("exercise-videos").upload(path, body, { contentType: "video/mp4" });
  await sb.from("exercise_media").insert({ id, exercise_id: squat, organization_id: org.id, kind: "video", storage_path: path, mime_type: "video/mp4", size_bytes: body.length, status: "ready" });
  await sb.from("exercise_alternatives").delete().eq("organization_id", org.id).eq("exercise_id", squat);
  for (const alt of ["leg-press", "goblet-squat"]) {
    await sb.from("exercise_alternatives").insert({ exercise_id: squat, alternative_id: await libId(sb, alt), organization_id: org.id });
  }
  return `/app/training/uebungen/${squat}`;
}

/** Geräte-Gedächtnis und Belohnungen anlegen, dann laufendes Training starten (nur lokal). */
async function startGymTools(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = svc();
  const me = await selfClient(sb, cfg.self.email);
  await seedGymTools(sb, { org: me.organization_id, clientId: me.id, locale });
  return prepareSelfWorkout(locale);
}

/** Laufendes Training des Selbst-Trackers (Kniebeuge + Bankdrücken) für den Werkzeug-Clip. */
async function prepareSelfWorkout(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = svc();
  const me = await selfClient(sb, cfg.self.email);
  const sessionId = "5eaea3ed-0000-4000-8000-00000000c001";
  await sb.from("workout_sessions").delete().eq("id", sessionId);
  await sb.from("workout_sessions").insert({ id: sessionId, organization_id: me.organization_id, client_id: me.id, title: TITLES[locale] ?? TITLES.de, status: "in_progress" });
  const rows = [];
  for (const [order, slug, kg] of [[0, "back-squat", 62.5], [1, "bench-press", 47.5]]) {
    const ex = (await sb.from("exercises").select("id, name_de").is("organization_id", null).eq("slug", slug).single()).data;
    for (let i = 0; i < 3; i++) rows.push({ id: crypto.randomUUID(), session_id: sessionId, organization_id: me.organization_id, client_id: me.id,
      exercise_id: ex.id, exercise_name: ex.name_de, exercise_order: order, set_index: i, weight_kg: kg, reps: 8 });
  }
  await sb.from("workout_sets").insert(rows);
  return `/kunde/training/session?id=${sessionId}`;
}

/** Fortschrittsfotos des Selbst-Trackers leeren und ein Vorlagenfoto (Vorderansicht) anlegen. */
async function preparePosePhoto() {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = svc();
  const me = await selfClient(sb, cfg.self.email);
  const old = (await sb.from("progress_photos").select("file_id").eq("client_id", me.id)).data ?? [];
  if (old.length) {
    const files = (await sb.from("files").select("id, path").in("id", old.map((p) => p.file_id))).data ?? [];
    await sb.storage.from("client-files").remove(files.map((f) => f.path));
    await sb.from("files").delete().in("id", files.map((f) => f.id));
  }
  const body = readFileSync(`${DEMO_MEDIA}/pose-guide.jpg`);
  const id = crypto.randomUUID();
  const path = `${me.organization_id}/${me.id}/progress_photo/${id}.jpg`;
  await sb.from("files").insert({ id, organization_id: me.organization_id, client_id: me.id, purpose: "progress_photo", path, mime_type: "image/jpeg", size_bytes: body.length, width: 720, height: 960 });
  await sb.storage.from("client-files").upload(path, body, { contentType: "image/jpeg" });
  await sb.from("files").update({ status: "ready" }).eq("id", id);
  const taken = new Date(Date.now() - 28 * 86400_000).toISOString().slice(0, 10);
  await sb.from("progress_photos").insert({ organization_id: me.organization_id, client_id: me.id, file_id: id, view: "front", taken_on: taken });
  return "/kunde/fortschritt";
}

/** Ziele, Vorschlag, Fasten und Supplements frisch anlegen (Selbst-Trackerin bzw. Lena mit Coach), Namen in der Aufnahmesprache (nur lokal). */
/** Einkaufsliste: Plan mit Mahlzeiten für Lena (Coach-Weg) bzw. Tagebuch der Selbst-Trackerin, Namen je Sprache, Haken leeren. */
async function prepareShopping(locale, who) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  if (who === "self") {
    const me = await selfClient(sb, cfg.self.email);
    await localizeNutrition(sb, me.id, locale);
    await sb.from("client_shopping_lists").delete().eq("client_id", me.id);
    return;
  }
  const lena = (await sb.from("clients").select("id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
  const coachUserId = (await sb.from("organization_members").select("user_id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single()).data.user_id;
  await seedShoppingPlan(sb, { org: cfg.demoOrg, coachUserId, clientId: lena.id, day: berlinDay });
  await localizeShopping(sb, { org: cfg.demoOrg, clientId: lena.id, locale });
}

async function prepareNutritionGoals(locale, who = "self") {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  if (who === "self") {
    const me = await selfClient(sb, cfg.self.email);
    const full = (await sb.from("clients").select("id, organization_id, user_id").eq("id", me.id).single()).data;
    await seedNutritionGoals(sb, { org: full.organization_id, clientId: full.id, userId: full.user_id, locale });
    await localizeNutrition(sb, me.id, locale);
  } else {
    const lena = (await sb.from("clients").select("id, organization_id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
    await seedNutritionGoals(sb, { org: lena.organization_id, clientId: lena.id, userId: null, byStaff: true, activeFast: false, kcal: 1900, suggested: 1800, locale });
  }
  await localizeSupplements(sb, locale);
}

/** Storno- und Korrekturbelege (nur lokal): zwei Forderungen für Lena mit Rechnung; eine storniert, eine bezahlt und teilweise erstattet. */
const CORRECTION_TEXTS = { de: "Online-Coaching Premium – Dezember", en: "Online Coaching Premium – December", tr: "Online Koçluk Premium – Aralık" };
async function prepareCorrections(locale = "de") {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const org = cfg.demoOrg;
  await sb.from("organizations").update({ legal_name: "Demo Coaching", address_line1: "Musterstraße 1", postal_code: "10115", city: "Berlin" }).eq("id", org);
  await sb.from("payment_settings").upsert({ organization_id: org, tax_mode: "small_business", tax_number: "12/345/67890", iban: "DE02120300000000202051", account_holder: "Demo Coaching", datev_consultant_number: 1001, datev_client_number: 1 }, { onConflict: "organization_id" });
  const coach = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const login = await coach.auth.signInWithPassword({ email: "coach@demo.coachwerk.invalid", password: process.env.DEMO_PASSWORD });
  if (login.error) throw new Error(`Anmeldung Coach: ${login.error.message}`);
  const lena = (await sb.from("clients").select("id").eq("organization_id", org).eq("first_name", "Lena").single()).data;
  const recipient = { name: "Lena Muster", address: "Beispielweg 5", postalCode: "80331", city: "München" };
  const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r; };
  const make = async () => {
    const id = crypto.randomUUID();
    must(await coach.from("coaching_payments").insert({ id, organization_id: org, client_id: lena.id, description: CORRECTION_TEXTS[locale] ?? CORRECTION_TEXTS.de, amount_cents: 14900 }), "Forderung");
    must(await coach.rpc("issue_invoice", { p_payment: id, p_recipient: recipient }), "Rechnung");
    return id;
  };
  const voided = await make();
  must(await coach.rpc("void_payment", { p_payment: voided }), "Storno");
  const refunded = await make();
  must(await coach.rpc("record_payment", { p_payment: refunded, p_method: "bank_transfer" }), "Zahlung");
  must(await coach.rpc("record_refund", { p_payment: refunded, p_amount_cents: 4900 }), "Erstattung");
  return `/app/zahlungen/${refunded}`;
}

/** Termin mit Lena für morgen 10:00 (feste ID, nur lokal) – der Clip verschiebt ihn. */
const DEMO_APPOINTMENT = "5eaea3ed-0000-4000-8000-00000000c001";
const APPOINTMENT_TITLES = { de: "Check-in per Video", en: "Video check-in", tr: "Görüntülü check-in" };
async function prepareAppointment(locale = "de") {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const lena = (await sb.from("clients").select("id").eq("organization_id", cfg.demoOrg).eq("first_name", "Lena").single()).data;
  const host = (await sb.from("organization_members").select("user_id").eq("organization_id", cfg.demoOrg).eq("role", "owner").limit(1).single()).data;
  const day = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
  // 10:00 Berlin (Winterzeit, UTC+1)
  const start = new Date(`${day}T09:00:00Z`);
  await sb.from("appointments").delete().eq("id", DEMO_APPOINTMENT);
  await sb.from("appointments").insert({ id: DEMO_APPOINTMENT, organization_id: cfg.demoOrg, title: APPOINTMENT_TITLES[locale] ?? APPOINTMENT_TITLES.de, kind: "checkin",
    host_user_id: host.user_id, client_id: lena.id, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 30 * 60000).toISOString(), location: "video", created_by: host.user_id });
}


/** KI-Formcheck: laufendes Training des Selbst-Trackers mit Kniebeugen (Wiederholungen noch leer); liefert die Startseite. */
const FORM_TITLES = { de: "Beine zu Hause", en: "Legs at home", tr: "Evde bacak" };
async function prepareFormCheckWorkout(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = svc();
  const me = await selfClient(sb, cfg.self.email);
  const sessionId = "5eaea3ed-0000-4000-8000-00000000f001";
  await sb.from("workout_sessions").delete().eq("id", sessionId);
  await sb.from("workout_sessions").insert({ id: sessionId, organization_id: me.organization_id, client_id: me.id, title: FORM_TITLES[locale] ?? FORM_TITLES.de, status: "in_progress" });
  const rows = [];
  for (const [order, slug] of [[0, "bodyweight-squat"], [1, "push-up"]]) {
    const ex = (await sb.from("exercises").select("id, name_de").is("organization_id", null).eq("slug", slug).single()).data;
    for (let i = 0; i < 3; i++) rows.push({ id: crypto.randomUUID(), session_id: sessionId, organization_id: me.organization_id, client_id: me.id,
      exercise_id: ex.id, exercise_name: ex.name_de, exercise_order: order, set_index: i, weight_kg: null, reps: null });
  }
  await sb.from("workout_sets").insert(rows);
  return `/kunde/training/session?id=${sessionId}`;
}
/** Speisekarten-Scanner: Freischaltung, heutige Einträge und Einwilligung (fiktive Karte: node scripts/help/menu-demo-image.mjs). */
async function prepareMenu(locale, who = "self") {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const email = who === "self" ? cfg.self.email : "kundin1@demo.coachwerk.invalid";
  await prepareMenuScan(svc(), { email, demoOrg: cfg.demoOrg, locale });
}
const menuSteps = [
  { wait: 900 },
  { tap: true, nav: true, from: "/kunde/ernaehrung", target: 'main [data-testid="menu-scan-link"]' }, { wait: 1000 },
  { tap: true, files: (l) => `.tmp/menu/menu-${l}.jpg`, target: 'main [data-testid="menu-scanner"] section:first-of-type button:nth-of-type(2)' }, { wait: 1300 },
  { tap: true, target: 'main [role="group"] button:nth-of-type(4)' }, { wait: 700 },
  { scrollTo: 'main [data-testid="menu-scan-submit"]', ms: 1200 }, { wait: 300 },
  { tap: true, target: 'main [data-testid="menu-scan-submit"]' }, { wait: 1500 },
  { scrollTo: 'main [data-testid="menu-target"]', ms: 1200 }, { wait: 1600 },
  { scroll: 330, ms: 1800 }, { wait: 900 },
  { tap: true, target: 'main [data-testid="menu-dish"] button' }, { wait: 1600 },
];
/** Kühlschrank-Rezept: Freischaltung, heutige Einträge und Einwilligung (fiktiver Kühlschrank: node scripts/help/fridge-demo-image.mjs). */
async function prepareFridge(locale, who = "self") {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const email = who === "self" ? cfg.self.email : "kundin1@demo.coachwerk.invalid";
  await prepareFridgeRecipe(svc(), { email, demoOrg: cfg.demoOrg, locale });
}
const fridgeSteps = [
  { wait: 900 },
  { tap: true, nav: true, from: "/kunde/ernaehrung", target: 'main [data-testid="fridge-link"]' }, { wait: 1000 },
  { tap: true, files: () => ".tmp/fridge/fridge.jpg", target: 'main [data-testid="fridge-form"] section:first-of-type .grid button:nth-of-type(2)' }, { wait: 1300 },
  { tap: true, target: 'main [role="group"] button:nth-of-type(4)' }, { wait: 700 },
  { scrollTo: 'main [data-testid="fridge-submit"]', ms: 1200 }, { wait: 300 },
  { tap: true, target: 'main [data-testid="fridge-submit"]' }, { wait: 1800 },
  { scrollTo: 'main [data-testid="fridge-target"]', ms: 1000 }, { wait: 1400 },
  { scroll: 420, ms: 2200 }, { wait: 900 },
  { scroll: 380, ms: 2000 }, { wait: 700 },
  { scrollTo: 'main [data-testid="fridge-recipe"] select', ms: 900 }, { wait: 500 },
  { tap: true, target: 'main [data-testid="fridge-recipe"] button' }, { wait: 1800 },
];

export const CLIPS = [
  // ---- Coaches (Desktop) ----
  { id: "coach-clients", feature: "clients", as: "coach", device: "desktop", start: "/app/kunden", steps: [
    { hover: true, target: 'main a[href="/app/kunden/neu"]' }, { wait: 400 },
    // Globale Suche (Strg + K) mit Profilbildern
    { tap: true, target: 'aside [data-testid="search-open"]' }, { wait: 400 },
    { type: "Lena", target: '[data-testid="search-input"]' }, { wait: 1300 },
    { tap: true, nav: true, from: "/app/kunden", target: '[data-testid="search-dialog"] a[data-group="clients"]' }, { wait: 900 },
    { hover: true, target: 'main [data-testid="avatar-editor"]' }, { wait: 500 },
    { scroll: 520, ms: 2200 }, { wait: 700 }, { scroll: -260, ms: 1400 },
  ] },
  { id: "coach-training", feature: "training", as: "coach", device: "desktop", start: "/app/training", steps: [
    { tap: true, nav: true, from: "/app/training", target: 'main a[href^="/app/training/"][href*="-"]' }, { wait: 900 },
    { scroll: 560, ms: 2400 }, { wait: 800 }, { scroll: 560, ms: 2400 },
  ] },
  { id: "coach-templates", feature: "templates", as: "coach", device: "desktop", start: "/app/vorlagen", steps: [
    { hover: true, target: 'main a[href="/app/vorlagen/push-pull-beine-6-tage"]' }, { wait: 500 },
    { tap: true, nav: true, from: "/app/vorlagen", target: 'main a[href="/app/vorlagen/oberkoerper-unterkoerper-4-tage"]' }, { wait: 900 },
    { scroll: 480, ms: 2200 }, { wait: 600 }, { scroll: -480, ms: 1600 },
    { tap: true, nav: true, from: "/app/vorlagen/oberkoerper-unterkoerper-4-tage", target: 'main button[type="submit"]' }, { wait: 1200 },
    { scroll: 420, ms: 2000 },
  ] },
  { id: "coach-checkins", feature: "checkins", as: "coach", device: "desktop", start: "/app/check-ins", steps: [
    { hover: true, target: 'main a[href="/app/check-ins?f=submitted"]' }, { wait: 300 },
    { tap: true, nav: true, from: "/app/check-ins", target: 'main a[href^="/app/check-ins/"][href*="-"]' }, { wait: 900 },
    { scroll: 520, ms: 2200 }, { wait: 800 }, { scroll: 520, ms: 2200 },
  ] },
  { id: "coach-progress", feature: "progress", as: "coach", device: "desktop", start: "/app/kunden/{client}/fortschritt", steps: [
    { scroll: 260, ms: 1400 }, { wait: 400 },
    { tap: true, target: 'main a[href*="metric=waist"]' }, { wait: 1600 },
    { tap: true, target: 'main a[href*="metric=steps"]' }, { wait: 1400 },
    { scroll: 400, ms: 1800 },
  ] },
  // Neues Tagebuch aus Sicht der Kundin mit Plan vom Coach: Trainingstag-Ziel, Suche beim Tippen, Ein-Tipp-Plus, Wochenauswertung
  { id: "coach-nutrition", feature: "nutrition", as: "client", device: "mobile", start: "/kunde/ernaehrung", prepare: resetClientNutrition, steps: [
    { wait: 700 }, { scroll: 330, ms: 1500 }, { wait: 600 },
    { tap: true, target: '[data-testid="slot-breakfast"] button:has(.lucide-plus)' }, { wait: 700 },
    { type: { de: "Haferfl", en: "oat fl", tr: "yulaf" }, target: "#diary-q" }, { wait: 1300 },
    { tap: true, target: 'dialog[open] ul > li:first-child button[aria-label]' }, { wait: 1300 },
    { tap: true, target: '[data-testid="slot-breakfast"] button:has(.lucide-plus)' }, { wait: 700 },
    { type: { de: "Banane", en: "banana", tr: "yumurta" }, target: "#diary-q" }, { wait: 1300 },
    { tap: true, target: 'dialog[open] ul > li:first-child button[aria-label]' }, { wait: 1300 },
    { scroll: 360, ms: 1600 }, { wait: 700 },
    { tap: true, nav: true, from: "/kunde/ernaehrung", target: 'main a[href^="/kunde/ernaehrung/woche"]' }, { wait: 900 },
    { scroll: 560, ms: 2400 }, { wait: 500 }, { scroll: 420, ms: 1800 },
  ] },
  { id: "coach-mealPhotos", feature: "mealPhotos", as: "coach", device: "desktop", start: "/app/kunden/{client}", steps: [
    { tap: true, nav: true, from: "/app/kunden/{client}", target: 'main a[href="/app/kunden/{client}/mahlzeitenfotos"]' }, { wait: 1200 },
    { scroll: 420, ms: 2200 }, { wait: 900 },
    { hover: true, target: 'main textarea[name="body"]' }, { wait: 600 }, { scroll: 420, ms: 2000 },
  ] },
  { id: "coach-nutritionGoals", feature: "nutritionGoals", as: "coach", device: "desktop", start: "/app/kunden/{client}", prepare: (l) => prepareNutritionGoals(l, "coach"), steps: [
    { tap: true, nav: true, from: "/app/kunden/{client}", target: 'main a[href="/app/kunden/{client}/ernaehrungsziele"]' }, { wait: 1200 },
    { hover: true, target: 'main [data-testid="target-accept"]' }, { wait: 900 },
    { tap: true, target: 'main [data-testid="target-accept"]' }, { wait: 1500 },
    { scroll: 420, ms: 2000 }, { wait: 700 }, { scroll: 420, ms: 2000 }, { wait: 600 },
  ] },
  { id: "coach-shopping", feature: "shopping", as: "client", device: "mobile", start: "/kunde/ernaehrung/einkaufsliste", prepare: (l) => prepareShopping(l, "coach"), steps: [
    { wait: 900 },
    { tap: true, target: 'main button[aria-pressed]:has-text("4")' }, { wait: 900 },
    { tap: true, target: 'main button:has(.lucide-plus):not([type=submit])' }, { wait: 1100 },
    { scroll: 360, ms: 1600 }, { wait: 400 },
    { tap: true, target: 'main [data-testid="shop-item"] >> nth=0' }, { wait: 500 },
    { tap: true, target: 'main [data-testid="shop-item"] >> nth=1' }, { wait: 500 },
    { tap: true, target: 'main [data-testid="shop-item"] >> nth=3' }, { wait: 900 },
    { scroll: -360, ms: 1200 }, { wait: 300 },
    { tap: true, target: 'main [data-testid="tab-prep"]' }, { wait: 1200 },
    { scroll: 480, ms: 2200 }, { wait: 600 }, { scroll: 480, ms: 2200 }, { wait: 600 },
  ] },
  { id: "coach-booking", feature: "booking", as: "coach", device: "desktop", start: "/coach/demo-coaching", prepare: prepareBooking, steps: [
    { scroll: 420, ms: 1800 }, { wait: 500 },
    { hover: true, target: 'main a[href^="/coach/demo-coaching/buchen/"]' }, { wait: 400 },
    { tap: true, nav: true, from: "/coach/demo-coaching", target: 'main a[href^="/coach/demo-coaching/buchen/"]' }, { wait: 900 },
    { tap: true, target: "main details summary" }, { wait: 900 },
    { scroll: 520, ms: 2200 }, { wait: 600 }, { scroll: 600, ms: 2400 },
  ] },
  { id: "coach-invoiceExport", feature: "invoiceExport", as: "coach", device: "desktop", start: prepareCorrections, steps: [
    { scrollTo: '[data-testid="corrections"]', ms: 2000 }, { wait: 700 },
    { tap: true, target: '[data-testid="corrections"] a' }, { wait: 1800 },
    { scroll: 420, ms: 2200 }, { wait: 900 }, { scroll: -420, ms: 1400 },
    { go: "/app/zahlungen/export" }, { wait: 400 },
    { hover: true, target: 'main input[type="month"]' }, { wait: 500 },
    { hover: true, target: 'main a[href*="format=datev"]' }, { wait: 700 },
    { scroll: 480, ms: 2200 }, { wait: 900 },
  ] },
  { id: "coach-dictation", feature: "dictation", as: "coach", device: "desktop", start: "/app/check-ins/{checkin}", prepare: prepareDictation, init: fakeSpeech, steps: [
    { scroll: 520, ms: 2000 }, { wait: 400 },
    { hover: true, target: 'main textarea' }, { wait: 300 },
    { tap: true, target: { role: "button", name: /Diktieren|Dictate|Dikte/ } }, { wait: 1400 },
    { tap: true, target: { role: "button", name: /Verstanden|Understood|Anladım/ } }, { wait: 5600 },
    { hover: true, target: 'main textarea' }, { wait: 1200 },
  ] },
  { id: "coach-privacy", feature: "privacy", as: "coach", device: "desktop", start: "/app/datenschutz", steps: [
    { scroll: 400, ms: 2000 }, { wait: 600 },
    { tap: true, nav: true, from: "/app/datenschutz", target: 'aside a[href="/app/team"]' }, { wait: 900 },
    { scroll: 400, ms: 2000 },
  ] },
  { id: "coach-communication", feature: "communication", as: "coach", device: "desktop", start: "/app/nachrichten", prepare: prepareAppointment, steps: [
    { hover: true, target: 'a[href="/app/nachrichten/rundnachrichten"]' }, { wait: 300 },
    { tap: true, nav: true, from: "/app/nachrichten", target: 'a[href="/app/nachrichten/rundnachrichten"]' }, { wait: 800 },
    { hover: true, target: 'main select[name="audience"]' }, { wait: 500 },
    { scroll: 480, ms: 2000 }, { wait: 700 },
    { go: "/app/community/{space}" }, { wait: 500 },
    { scroll: 620, ms: 2600 }, { wait: 900 }, { scroll: 560, ms: 2200 },
    // Termin verschieben: Kunde wird automatisch benachrichtigt
    { go: "/app/kalender/5eaea3ed-0000-4000-8000-00000000c001" }, { wait: 600 },
    { tap: true, target: '[data-testid="appointment-edit"]' }, { wait: 700 },
    { hover: true, target: '[data-testid="appointment-edit-form"] input[name="start"]' },
    { eval: () => { const el = document.querySelector('[data-testid="appointment-edit-form"] input[name="start"]'); el.value = el.value.slice(0, 11) + "15:00"; el.dispatchEvent(new Event("input", { bubbles: true })); } }, { wait: 900 },
    { tap: true, target: '[data-testid="appointment-edit-form"] button[type="submit"]' }, { wait: 2200 },
  ] },
  // Team-Challenge: Vorlage wählen (Formular füllt sich), dann laufende Challenge mit Team- und Einzelrangliste
  { id: "coach-challenges", feature: "challenges", as: "coach", device: "desktop", start: async (l) => { await prepareChallenge(l); return "/app/challenges"; }, steps: [
    { wait: 600 }, { scrollTo: '[data-testid="challenge-presets"]', ms: 1800 }, { wait: 500 },
    { tap: true, target: '[data-testid="challenge-presets"] a[href*="preset=steps100k"]' }, { wait: 1600 },
    { hover: true, target: 'main select[name="team_mode"]' }, { wait: 1200 },
    { scrollTo: 'main textarea[name="team_names"]', ms: 1400 }, { wait: 1200 },
    { go: "/app/challenges" }, { wait: 500 },
    { tap: true, nav: true, from: "/app/challenges", target: 'main ul a[href^="/app/challenges/"]' }, { wait: 1400 },
    { scrollTo: '[data-testid="team-board"]', ms: 1800 }, { wait: 1800 },
    { scrollTo: '[data-testid="staff-board"]', ms: 2200 }, { wait: 2600 },
  ] },
  { id: "coach-loyalty", feature: "loyalty", as: "coach", device: "desktop", start: "/app/kunden/{client}", prepare: prepareLoyalty, steps: [
    { wait: 600 },
    { scrollTo: '[data-testid="daily-check-history"]', ms: 2400 }, { wait: 2200 },
    { go: "/app/website" }, { wait: 400 },
    { scrollTo: '[data-testid="site-testimonials"]', ms: 2600 }, { wait: 1200 },
    { hover: true, target: '[data-testid="site-testimonials"] button' }, { wait: 900 },
    { go: "/coach/demo-coaching" }, { wait: 400 },
    { scrollTo: '[data-testid="site-stories"]', ms: 2600 }, { wait: 2200 },
    { go: "/app/automatisierungen" }, { wait: 400 },
    { scroll: 520, ms: 2200 }, { wait: 1500 },
  ] },
  // Urlaubsvertretung: Kollegin wählen, Zeitraum, Hinweise, speichern; danach Hinweis im Chat einer Kundin
  { id: "coach-substitution", feature: "substitution", as: "coach", device: "desktop", start: "/app/vertretung", prepare: prepareSubstitution, steps: [
    { wait: 900 },
    { hover: true, target: 'select[name="substitute"]' },
    { run: async (page) => { await page.locator('select[name="substitute"]').selectOption({ label: "Mara Klein" }); await page.waitForTimeout(600); } },
    { hover: true, target: 'input[name="to"]' },
    { run: async (page) => { const d = new Date(Date.now() + 13 * 86_400_000).toISOString().slice(0, 10); await page.locator('input[name="to"]').fill(d); await page.waitForTimeout(600); } },
    { type: { de: "Lena: Knie schonen, keine Sprünge.", en: "Lena: go easy on the knee, no jumps.", tr: "Lena: dizini koru, sıçrama yok." }, target: 'textarea[name="briefing"]' }, { wait: 500 },
    { tap: true, target: '[data-testid="substitution-form"] button[type="submit"]' }, { wait: 1800 },
    { scrollTo: '[data-testid="substitution-row"]', ms: 1400 }, { wait: 1800 },
    { go: "/app/nachrichten" }, { wait: 800 },
    { tap: true, nav: true, from: "/app/nachrichten", target: 'main a[href^="/app/nachrichten/"]:has-text("Lena")' }, { wait: 2600 },
  ] },
  // Lead-Quiz: Knopf auf der Coach-Website, 6 Fragen, Plan-Vorschau, Antworten senden, bewerteter Lead im CRM
  { id: "coach-leadQuiz", feature: "leadQuiz", as: "coach", device: "desktop", start: "/coach/demo-coaching", prepare: prepareLeadQuiz, steps: [
    { wait: 700 },
    { tap: true, nav: true, from: "/coach/demo-coaching", target: '[data-testid="site-quiz-cta"]' }, { wait: 700 },
    { tap: true, target: '[data-testid="quiz-start"]' }, { wait: 700 },
    { tap: true, target: '[data-testid="quiz-goal-fat_loss"]' }, { wait: 600 },
    { tap: true, target: '[data-testid="quiz-level-beginner"]' }, { wait: 600 },
    { tap: true, target: '[data-testid="quiz-days-3"]' }, { wait: 600 },
    { tap: true, target: '[data-testid="quiz-place-home"]' }, { wait: 600 },
    { tap: true, target: '[data-testid="quiz-obstacle-motivation"]' }, { wait: 600 },
    { tap: true, target: '[data-testid="quiz-start-now"]' }, { wait: 1600 },
    { scroll: 380, ms: 2200 }, { wait: 1200 },
    { scrollTo: "#anfrage", ms: 1600 },
    { type: "Lea", target: 'input[name="firstName"]' },
    { type: "lea@example.invalid", target: 'input[name="email"]' },
    { tap: true, target: 'input[name="consent"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="quiz-submit"]' }, { wait: 1800 },
    { go: "/app/interessenten" }, { wait: 1200 },
    { tap: true, nav: true, from: "/app/interessenten", target: 'main a[href^="/app/interessenten/"]:has(p:text-is("Lea"))' }, { wait: 1200 },
    { tap: true, target: '[data-testid="lead-quiz-card"] details > summary' }, { wait: 700 },
    { scroll: 420, ms: 2200 }, { wait: 1800 },
  ] },
  // Abbruch-Radar: Dashboard-Kachel, Gründe je Kunde, Nachrichtenvorschlag senden, Bewertung erklärt
  // Erfolgspost: aus der Kundenakte zum Generator, Folien ansehen, auf Story umschalten, Reel erstellen, Textvorschlag
  { id: "coach-socialPost", feature: "socialPost", as: "coach", device: "desktop", start: "/app/kunden/{client}", prepare: prepareSocialPost, steps: [
    { wait: 500 },
    { scrollTo: '[data-testid="client-social-post"]', ms: 1800 }, { wait: 900 },
    { tap: true, nav: true, from: "/app/kunden/{client}", target: '[data-testid="client-social-post"] a' }, { wait: 1200 },
    { scrollTo: '[data-testid="social-slides"]', ms: 2000 }, { wait: 2200 },
    { hover: true, target: '[data-testid="social-slide-beforeAfter"]' }, { wait: 1200 },
    { hover: true, target: '[data-testid="social-slide-curve"]' }, { wait: 1200 },
    { hover: true, target: '[data-testid="social-format"]' },
    { run: async (page) => { await page.getByTestId("social-format").selectOption("story"); await page.waitForTimeout(2500); } }, { wait: 1200 },
    { scrollTo: '[data-testid="social-reel"]', ms: 1600 }, { wait: 400 },
    { tap: true, target: '[data-testid="social-reel"]' }, { wait: 3800 },
    { scrollTo: '[data-testid="social-caption"]', ms: 1800 }, { wait: 1200 },
    { tap: true, target: '[data-testid="social-copy"]' }, { wait: 2200 },
  ] },
  // KI-Planentwurf: aus dem Kundenprofil öffnen, Hinweis tippen, Entwurf prüfen und als Plan-Entwurf übernehmen
  { id: "coach-aiPlan", feature: "aiPlan", as: "coach", device: "desktop", start: "/app/kunden/{client}", prepare: prepareAiPlanClip, steps: [
    { wait: 700 },
    { tap: true, nav: true, from: "/app/kunden/{client}", target: 'main a[href$="/ki-plan"]' }, { wait: 1200 },
    { scrollTo: '[data-testid="ai-plan"]', ms: 1400 }, { wait: 500 },
    { type: { de: "Fokus Po und Rücken", en: "Focus on glutes and back", tr: "Kalça ve sırta odak" }, target: '[data-testid="ai-plan"] textarea[name="note"]' }, { wait: 500 },
    { tap: true, target: '[data-testid="ai-plan"] button[type="submit"]' }, { wait: 2600 },
    { scrollTo: '[data-testid="ai-plan-draft"]', ms: 1800 }, { wait: 2000 },
    { scrollTo: '[data-testid="ai-plan-training"]', ms: 1800 }, { wait: 1400 },
    { scroll: 520, ms: 2200 }, { wait: 900 },
    { scrollTo: '[data-testid="ai-plan-nutrition"]', ms: 1800 }, { wait: 1600 },
    { scrollTo: '[data-testid="ai-plan-save"]', ms: 1600 }, { wait: 500 },
    { tap: true, target: '[data-testid="ai-plan-save"]' }, { wait: 2200 },
    { tap: true, nav: true, from: "/app/kunden/{client}/ki-plan", target: '[data-testid="ai-plan-saved"] a[href^="/app/training/"]' }, { wait: 1200 },
    { scroll: 480, ms: 2200 }, { wait: 1200 },
  ] },
  { id: "coach-churnRadar", feature: "churnRadar", as: "coach", device: "desktop", start: "/app", prepare: prepareChurnRadar, steps: [
    { wait: 600 },
    { scrollTo: '[data-testid="dashboard-radar"]', ms: 2200 }, { wait: 1800 },
    { tap: true, nav: true, from: "/app", target: '[data-testid="dashboard-radar"] a[href="/app/kundenbindung"]' }, { wait: 900 },
    { hover: true, target: '[data-testid="radar-list"] > li:nth-child(1) ul' }, { wait: 1600 },
    { hover: true, target: '[data-testid="radar-list"] > li:nth-child(3) ul' }, { wait: 1400 },
    { tap: true, target: '[data-testid="radar-prepare"]' }, { wait: 2600 },
    { tap: true, target: '[data-testid="radar-message"] button[type="submit"]' }, { wait: 2600 },
    { tap: true, target: 'main details > summary' }, { wait: 600 },
    { scroll: 400, ms: 1600 }, { wait: 2200 },
  ] },
  // Umsatz-Cockpit: Dashboard-Kachel, Kennzahlen, Verlauf mit Prognose, Hinweise, Upgrade mit vorausgefülltem Vertrag
  { id: "coach-revenue", feature: "revenue", as: "coach", device: "desktop", start: "/app", prepare: prepareRevenue, steps: [
    { wait: 600 },
    { scrollTo: '[data-testid="dashboard-revenue"]', ms: 2000 }, { wait: 1600 },
    { tap: true, nav: true, from: "/app", target: '[data-testid="dashboard-revenue"] a[href="/app/umsatz"]' }, { wait: 2200 },
    { scrollTo: '[data-testid="revenue-forecast"]', ms: 2000 }, { wait: 1800 },
    { hover: true, target: '[data-testid="revenue-hints"] > li[data-kind="expiring"]' }, { wait: 1300 },
    { hover: true, target: '[data-testid="revenue-hints"] > li[data-kind="atRisk"]' }, { wait: 1300 },
    { hover: true, target: '[data-testid="revenue-hints"] > li[data-kind="upgrade"]' }, { wait: 1300 },
    { tap: true, nav: true, from: "/app/umsatz", target: '[data-testid="revenue-hints"] > li[data-kind="upgrade"] a' }, { wait: 2800 },
  ] },
  // Ziel-Prognose in der Kundenakte: Kurzkarte, Prognose-Karte, Tempo fürs Zieldatum (Hinweis), Was-wäre-wenn-Regler
  { id: "coach-forecast", feature: "forecast", as: "coach", device: "desktop", start: "/app/kunden/{client}", prepare: prepareForecast, steps: [
    { wait: 700 },
    { hover: true, target: '[data-testid="goal-forecast-summary"] a' }, { wait: 1200 },
    { tap: true, nav: true, from: "/app/kunden/{client}", target: '[data-testid="goal-forecast-summary"] a' }, { wait: 1200 },
    { scrollTo: '[data-testid="goal-forecast"]', ms: 1400 }, { wait: 1600 },
    { tap: true, target: '[data-testid="forecast-required"]' }, { wait: 2200 },
    { run: slideForecast(0.5, 1800) }, { wait: 1800 },
    { tap: true, target: '[data-testid="forecast-reset"]' }, { wait: 1800 },
  ] },
  // KI-Antworten im eigenen Stil: Vorschläge holen, einen übernehmen, anpassen, selbst senden
  { id: "coach-chatReply", feature: "chatReply", as: "coach", device: "desktop", start: startChatReply, steps: [
    { wait: 1200 },
    { hover: true, target: '[data-testid="chat-reply-button"]' }, { wait: 500 },
    { tap: true, target: '[data-testid="chat-reply-button"]' }, { wait: 2600 },
    { hover: true, target: '[data-testid="chat-reply-suggestion"]:nth-child(1)' }, { wait: 1000 },
    { hover: true, target: '[data-testid="chat-reply-suggestion"]:nth-child(2)' }, { wait: 1400 },
    { tap: true, target: '[data-testid="chat-reply-suggestion"]:nth-child(2) button' }, { wait: 1600 },
    // Text am Ende ergänzen (Cursor ans Ende, nicht in die Mitte klicken); Sprache aus <html lang>
    { run: async (page) => {
      const ta = page.locator('textarea[id^="composer-"]');
      const lang = await page.evaluate(() => document.documentElement.lang.slice(0, 2));
      await ta.evaluate((el) => { el.focus(); el.setSelectionRange(el.value.length, el.value.length); });
      await ta.pressSequentially({ de: " Bis Donnerstag!", en: " See you Thursday!", tr: " Perşembe görüşürüz!" }[lang] ?? " Bis Donnerstag!", { delay: 110 });
    } }, { wait: 900 },
    { tap: true, target: 'textarea[id^="composer-"] ~ button' }, { wait: 2400 },
  ] },
  // Sprach-Check-in: Kundin spricht ~30 s, KI füllt die Fragen aus und fasst für den Coach zusammen
  { id: "coach-voiceCheckin", feature: "voiceCheckin", as: "client", device: "mobile", start: startVoiceCheckin, init: fakeVoiceSpeech, steps: [
    { wait: 900 },
    { tap: true, target: { role: "button", name: /Jetzt einsprechen|Speak now|Şimdi konuş/ } }, { wait: 1200 },
    { tap: true, target: { role: "button", name: /Verstanden|Understood|Anladım/ } }, { wait: 9500 },
    { tap: true, target: '[data-testid="voice-fill"]' }, { wait: 2600 },
    { scrollTo: '[data-testid="voice-summary"]', ms: 1400 }, { wait: 2200 },
    { scroll: 700, ms: 2600 }, { wait: 800 }, { scroll: 700, ms: 2600 }, { wait: 1200 },
  ] },
  // Kunden-App-Branding: App-Name und Farbe eintragen, Vorschau aktualisiert sich, Logo/Icon, eigene Domain mit DNS-Eintrag
  { id: "coach-appBranding", feature: "appBranding", as: "coach", device: "desktop", start: "/app/branding", prepare: prepareAppBranding, cleanup: cleanupAppBranding, steps: [
    { wait: 900 },
    { hover: true, target: '[data-testid="branding-preview"]' }, { wait: 1200 },
    { type: "PEAK Coaching", target: 'input[name="app_name"]' }, { wait: 500 },
    { type: "#FF6B35", target: 'input[name="accent_color"]' }, { wait: 500 },
    { tap: true, target: 'form:has(input[name="app_name"]) button[type="submit"]' }, { wait: 2400 },
    { hover: true, target: '[data-testid="branding-homescreen"]' }, { wait: 1800 },
    { scrollTo: '[data-testid="branding-icon"]', ms: 1800 }, { wait: 1400 },
    { scrollTo: '[data-testid="dns-records"]', ms: 1800 }, { wait: 2600 },
  ] },
  // Menü: Gruppen aufklappen, „?“ zeigt die Kurzerklärung, Reihenfolge in den Einstellungen
  { id: "coach-menu", feature: "menu", as: "coach", device: "desktop", start: "/app", steps: [
    { eval: () => localStorage.removeItem("cw-nav-groups") }, { go: "/app" }, { wait: 900 },
    { tap: true, target: '[data-nav-group="coaching"] > button' }, { wait: 700 },
    { hover: true, target: 'li:has(> div > a[href="/app/vorlagen"])' }, { wait: 500 },
    { tap: true, target: '[aria-controls="nav-help--app-vorlagen"]' }, { wait: 2600 },
    { tap: true, target: '[data-nav-group="sales"] > button' }, { wait: 700 },
    { hover: true, target: 'li:has(> div > a[href="/app/vertraege"])' }, { wait: 500 },
    { tap: true, target: '[aria-controls="nav-help--app-vertraege"]' }, { wait: 2600 },
    { go: "/app/einstellungen" }, { wait: 400 },
    { scrollTo: '[data-testid="nav-order"]', ms: 2200 }, { wait: 1800 },
  ] },
  { id: "coach-exerciseVideos", feature: "exerciseVideos", as: "coach", device: "desktop", start: prepareExerciseVideo, steps: [
    { scroll: 760, ms: 2400 }, { wait: 400 },
    { tap: true, target: '[data-testid="exercise-video-manager"] video' }, { wait: 3200 },
    { scroll: 420, ms: 1800 }, { wait: 400 },
    { hover: true, target: '[data-testid="exercise-alternatives"] li' }, { wait: 900 },
  ] },
  // Kundenakte → Lauftraining (Plan vom Coach, Wochenkilometer, Bestzeiten) → GPX-Lauf mit Karte und Splits
  { id: "coach-running", feature: "running", as: "coach", device: "desktop", start: "/app/kunden/{client}", prepare: (l) => prepareRunning(l, "coach"), steps: [
    { tap: true, nav: true, from: "/app/kunden/{client}", target: 'main a[href="/app/kunden/{client}/laufen"]' }, { wait: 1800 },
    { scroll: 520, ms: 2200 }, { wait: 700 }, { scroll: 520, ms: 2200 }, { wait: 500 },
    { tap: true, nav: true, from: "/app/kunden/{client}/laufen", target: 'main [data-testid="run-list"] li:has(svg.lucide-map-pin) a' }, { wait: 3000 },
    { scroll: 560, ms: 2200 }, { wait: 800 }, { scroll: 520, ms: 2000 }, { wait: 600 },
  ] },
  // Planbauer: Zirkel mit Art Zirkel/AMRAP/EMOM → Kundenakte mit Zirkel-Ergebnissen und Rundenzeiten
  { id: "coach-circuits", feature: "circuits", as: "coach", device: "desktop", start: async (l) => `/app/training/${await prepareCircuits(l, "coach")}`, steps: [
    { wait: 500 }, { scrollTo: '[data-testid="circuit-A"]', ms: 2000 }, { wait: 1200 },
    { tap: true, target: '[data-testid="circuit-A"] [role="radio"]:nth-child(2)' }, { wait: 1800 },
    { tap: true, target: '[data-testid="circuit-A"] [role="radio"]:nth-child(3)' }, { wait: 1800 },
    { tap: true, target: '[data-testid="circuit-A"] [role="radio"]:nth-child(1)' }, { wait: 2600 },
    { go: "/app/kunden/{client}" }, { wait: 400 },
    { scrollTo: '[data-testid="coach-circuit-result"]', ms: 2400 }, { wait: 3200 },
  ] },
  // Kundenakte → freigegebene Gesundheitsdaten: Zyklusphase mit Phasenleiste und Vorschlag
  { id: "coach-cycleSync", feature: "cycleSync", as: "coach", device: "desktop", start: async (l) => { await prepareCycle(l); return "/app/kunden/{client}"; }, steps: [
    { wait: 900 },
    { tap: true, nav: true, from: "/app/kunden/{client}", target: 'main a[href$="/gesundheit"]' }, { wait: 1400 },
    { scrollTo: '[data-testid="cycle-phase-bar"]', ms: 1600 }, { wait: 3600 },
    { scroll: 420, ms: 2000 }, { wait: 1600 },
  ] },
  // Kundenakte → freigegebene Gesundheitsdaten: Erholungsampel mit Einzelwerten, 14-Tage-Verlauf und Tabelle
  { id: "coach-recovery", feature: "recovery", as: "coach", device: "desktop", start: async (l) => { await prepareRecovery(l); return "/app/kunden/{client}"; }, steps: [
    { wait: 900 },
    { tap: true, nav: true, from: "/app/kunden/{client}", target: 'main a[href$="/gesundheit"]' }, { wait: 1400 },
    { scrollTo: '[data-testid="recovery-card"]', ms: 1600 }, { wait: 3600 },
    { scroll: 480, ms: 2200 }, { wait: 2000 },
  ] },
  // KI-Formcheck (Kundin Lena, Kamera frontal): Kniebeugen zählen, Knie-Hinweis, Auswertung
  { id: "coach-formCheck", feature: "formCheck", as: "client", device: "desktop", camera: "formcheck-squat-front", start: "/kunde/training/formcheck", steps: [
    { eval: "localStorage.setItem('cw-form-check', JSON.stringify({ voice: false, skeletonOnly: false }))" },
    { wait: 900 },
    { tap: true, target: 'main [data-testid="form-check-start"]' }, { wait: 16500 },
    { tap: true, target: 'main [data-testid="form-check-stop"]' }, { wait: 1200 },
    { scrollTo: '[data-testid="form-check-summary"]', ms: 1400 }, { wait: 3200 },
  ] },
  // ---- Selbst-Tracker (Smartphone) ----
  // Zyklus: Phase und Vorschlag → Einstellungen → Training mit Phasenkarte → Tagebuch mit Kalorienzuschlag
  { id: "self-cycleSync", feature: "cycleSync", as: "self", device: "mobile", start: async (l) => { await prepareCycle(l); return "/kunde/zyklus"; }, steps: [
    { wait: 600 }, { scrollTo: '[data-testid="cycle-phase-card"]', ms: 1600 }, { wait: 3200 },
    { scrollTo: '[data-testid="cycle-sync-settings"]', ms: 1800 }, { wait: 2000 },
    { go: "/kunde/training" }, { wait: 1600 }, { scrollTo: '[data-testid="cycle-lighter"]', ms: 1200 }, { wait: 800 },
    { tap: true, nav: true, from: "/kunde/training", target: '[data-testid="cycle-lighter"] a' }, { wait: 3200 },
    { go: "/kunde/ernaehrung" }, { wait: 600 }, { scrollTo: '[data-testid="cycle-kcal"]', ms: 1000 }, { wait: 2800 },
  ] },
  // Erholung: rote Ampel mit Werten → Eingabe und Apple Health → Training startet automatisch leichter
  { id: "self-recovery", feature: "recovery", as: "self", device: "mobile", start: async (l) => { await prepareRecovery(l); return "/kunde/erholung"; }, steps: [
    { wait: 600 }, { scrollTo: '[data-testid="recovery-signals"]', ms: 1400 }, { wait: 3000 },
    { scrollTo: '[data-testid="recovery-history"]', ms: 1000 }, { wait: 1400 },
    { scrollTo: '[data-testid="recovery-log-list"]', ms: 1600 }, { wait: 1400 },
    { scrollTo: '[data-testid="recovery-apple"]', ms: 1400 }, { wait: 1800 },
    { go: "/kunde/training" }, { wait: 1400 }, { scrollTo: '[data-testid="recovery-auto"]', ms: 1400 }, { wait: 1600 },
    { tap: true, nav: true, from: "/kunde/training", target: '[data-testid="recovery-auto"] a' }, { wait: 3600 },
  ] },
  // Zirkel-Vorlage starten → geführter Ablauf: Übung, Erledigt, Pause mit Countdown, nächste Übung → Sätze abgehakt
  { id: "self-circuits", feature: "circuits", as: "self", device: "mobile", start: async (l) => { await prepareCircuits(l, "self"); return "/kunde/training"; }, steps: [
    { wait: 500 }, { scrollTo: '[data-testid="own-circuits"]', ms: 1800 }, { wait: 600 },
    { tap: true, target: '[data-testid="own-circuit-item"] summary' }, { wait: 2200 },
    { scrollTo: '[data-testid="circuit-presets"]', ms: 1600 }, { wait: 600 },
    { tap: true, target: '[data-testid="circuit-preset-item"]:has(a[href*="preset=zirkel-studio-maschinen"]) summary' }, { wait: 2000 },
    { tap: true, nav: true, from: "/kunde/training", target: 'main a[href*="preset=zirkel-studio-maschinen"]' }, { wait: 1200 },
    { tap: true, target: '[data-testid="circuit-open"]' }, { wait: 1300 },
    { tap: true, target: 'dialog[open] [data-testid="circuit-go"]' }, { wait: 2200 },
    { tap: true, target: 'dialog[open] [data-testid="circuit-done"]' }, { wait: 3000 },
    { tap: true, target: 'dialog[open] [data-testid="circuit-runner"] button:has(svg.lucide-skip-forward)' }, { wait: 2000 },
    { tap: true, target: 'dialog[open] [data-testid="circuit-done"]' }, { wait: 2600 },
    { tap: true, target: 'dialog[open] button[aria-label]:has(svg.lucide-x)' }, { wait: 900 },
    { scroll: 420, ms: 2000 }, { wait: 1200 },
  ] },
  // Training mit Kniebeugen → Formcheck öffnen → Kamera (seitlich): Wiederholungen, Hinweise → Auswertung → Wdh. eintragen
  { id: "self-formCheck", feature: "formCheck", as: "self", device: "mobile", camera: "formcheck-squat-side", start: prepareFormCheckWorkout, steps: [
    { eval: "localStorage.setItem('cw-form-check', JSON.stringify({ voice: false, skeletonOnly: false }))" },
    { wait: 700 },
    { tap: true, target: '[data-testid="exercise-0"] [data-testid="form-check-open"]' }, { wait: 1800 },
    { tap: true, target: 'dialog[open] [data-testid="form-check-start"]' }, { wait: 17500 },
    { tap: true, target: 'dialog[open] [data-testid="form-check-stop"]' }, { wait: 3200 },
    { tap: true, target: 'dialog[open] [data-testid="form-check-use"]' }, { wait: 2400 },
  ] },
  { id: "self-training", feature: "training", as: "self", device: "mobile", start: "/kunde/training", steps: [
    { scroll: 240, ms: 1400 }, { wait: 300 },
    { tap: true, nav: true, from: "/kunde/training", target: 'main a[href^="/kunde/training/verlauf/"]' }, { wait: 900 },
    { scroll: 500, ms: 2200 }, { wait: 600 }, { scroll: 500, ms: 2200 },
  ] },
  { id: "self-progress", feature: "progress", as: "self", device: "mobile", start: "/kunde/fortschritt", steps: [
    { scroll: 330, ms: 1600 }, { wait: 400 },
    { tap: true, target: 'main a[href*="metric=waist"]' }, { wait: 1500 },
    { tap: true, target: 'main a[href*="metric=steps"]' }, { wait: 1500 },
    { scroll: 500, ms: 2000 },
  ] },
  // Ziel-Prognose: Kurzkarte auf der Startseite, Prognose mit Kurve, Regler schneller und langsamer
  { id: "self-forecast", feature: "forecast", as: "self", device: "mobile", start: "/kunde", prepare: prepareForecast, steps: [
    { wait: 600 },
    { scrollTo: '[data-testid="goal-forecast-summary"]', ms: 1600 }, { wait: 1200 },
    { tap: true, nav: true, from: "/kunde", target: '[data-testid="goal-forecast-summary"] a' }, { wait: 2000 },
    { scrollTo: '[data-testid="goal-forecast"] figure', ms: 1600 }, { wait: 900 },
    { run: slideForecast(0.85, 2000) }, { wait: 1800 },
    { run: slideForecast(0.25, 2000) }, { wait: 1800 },
    { tap: true, target: '[data-testid="forecast-reset"]' }, { wait: 1600 },
  ] },
  { id: "self-habits", feature: "habits", as: "self", device: "mobile", start: "/kunde/gewohnheiten", prepare: resetHabits, steps: [
    { tap: true, target: 'main button[aria-pressed="false"]' }, { wait: 1200 },
    { tap: true, target: 'main button[aria-pressed="false"]' }, { wait: 1200 },
    { scroll: 300, ms: 1600 },
  ] },
  { id: "self-achievements", feature: "achievements", as: "self", device: "mobile", start: "/kunde", prepare: resetAchievements, steps: [
    { wait: 700 },
    { tap: true, nav: true, from: "/kunde", target: 'main a[href="/kunde/erfolge"]' }, { wait: 1200 },
    { scroll: 420, ms: 2000 }, { wait: 600 }, { scroll: 520, ms: 2200 }, { wait: 500 },
  ] },
  // Tagesform: drei Tipps auf der Startseite, dann der Verlauf unter Fortschritt
  { id: "self-dailyCheck", feature: "dailyCheck", as: "self", device: "mobile", start: "/kunde", prepare: prepareDaily, steps: [
    { wait: 600 },
    { scrollTo: '[data-testid="daily-check"]', ms: 1600 }, { wait: 500 },
    { tap: true, target: '[data-testid="daily-mood-4"]' }, { wait: 450 },
    { tap: true, target: '[data-testid="daily-energy-5"]' }, { wait: 450 },
    { tap: true, target: '[data-testid="daily-sleep-3"]' }, { wait: 1300 },
    { go: "/kunde/fortschritt" }, { wait: 300 },
    { scrollTo: '[data-testid="daily-check-history"]', ms: 2600 }, { wait: 2600 },
  ] },
  // Wochen-Video: Name an, Link aus, dann läuft das Video; danach Gewicht statt Strecke wählen
  { id: "self-weekRecap", feature: "weekRecap", as: "self", device: "mobile", start: "/kunde/wochenvideo", prepare: prepareWeekRecap, steps: [
    { wait: 900 },
    { scroll: 1500, ms: 1800 }, { wait: 300 },
    { tap: true, target: '[data-testid="week-name"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="week-link"]' }, { wait: 300 },
    { scroll: -2000, ms: 1200 }, { wait: 19500 },
    { scroll: 900, ms: 1800 }, { wait: 300 },
    { tap: true, target: '[data-testid="week-stat-activity_km"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="week-stat-weight"]' }, { wait: 600 },
    { scroll: -2000, ms: 1200 }, { wait: 9000 },
  ] },
  // Jahresrückblick: Hinweis auf der Startseite, Werte wählen, Vorschau der Story-Karte
  { id: "self-yearReview", feature: "yearReview", as: "self", device: "mobile", start: "/kunde", steps: [
    { wait: 700 },
    { tap: true, nav: true, from: "/kunde", target: '[data-testid="year-review-teaser"]' }, { wait: 1000 },
    { scroll: 380, ms: 1400 },
    { tap: true, target: '[data-testid="share-stat-workouts"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="share-stat-volume_kg"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="share-stat-records"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="share-stat-active_days"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="share-stat-top_exercise"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="share-name"]' }, { wait: 1200 },
    { scroll: 1250, ms: 2600 }, { wait: 2400 },
  ] },
  // Neues Tagebuch: Plus am Frühstück, Suche beim Tippen (Grunddatenbank), Ein-Tipp-Plus, dann Wochenauswertung
  // Tagebuch im Tagebuch-Stil: Plus → Lebensmittel → Mahlzeit wählen → Suche; Wasser; morgen vorplanen
  { id: "self-nutrition", feature: "nutrition", as: "self", device: "mobile", start: "/kunde/ernaehrung", prepare: resetNutrition, steps: [
    { wait: 900 },
    { tap: true, target: '[data-testid="diary-fab"]' }, { wait: 900 },
    { tap: true, target: '[data-testid="sheet-food"]' }, { wait: 1100 },
    { tap: true, target: '[data-testid="sheet-meal-breakfast"]' }, { wait: 700 },
    { type: { de: "Haferfl", en: "oat fl", tr: "yulaf" }, target: "#diary-q" }, { wait: 1300 },
    { tap: true, target: 'dialog[open] ul > li:first-child button[aria-label]' }, { wait: 1300 },
    { tap: true, target: '[data-testid="add-breakfast"]' }, { wait: 700 },
    { type: { de: "Banane", en: "banana", tr: "yumurta" }, target: "#diary-q" }, { wait: 1300 },
    { tap: true, target: 'dialog[open] ul > li:first-child button[aria-label]' }, { wait: 1500 },
    { scrollTo: '[data-testid="water-row"]', ms: 1400 }, { wait: 400 },
    { tap: true, target: '[data-testid="water-row"] button:has(.lucide-plus)' }, { wait: 1200 },
    { eval: () => window.scrollTo({ top: 0, behavior: "smooth" }) }, { wait: 900 },
    { run: async (page) => {
      const d = new Date(Date.now() + 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
      await page.locator(`[data-testid="day-${d}"]`).click(); await page.waitForURL(/date=/);
    } }, { wait: 2800 },
  ] },
  // Wochenkonto, Augenmaß-Training (schätzen → auflösen), Tracking-Pause planen
  { id: "self-nutritionSmart", feature: "nutritionSmart", as: "self", device: "mobile", start: "/kunde/ernaehrung", prepare: async (l) => { await resetNutrition(l); await clearPause({ bank: true }); await localizeSupplements(createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }), l); }, steps: [
    { eval: () => { localStorage.removeItem("cw-eyeball"); localStorage.removeItem("cw-eyeball-log"); localStorage.removeItem("cw-diary-scope"); } }, { go: "/kunde/ernaehrung" }, { wait: 700 },
    { tap: true, target: '[data-testid="diary-scope-week"]' }, { wait: 2400 },
    { tap: true, target: '[data-testid="diary-scope-day"]' }, { wait: 600 },
    { scrollTo: '[data-testid="week-bank"]', ms: 1600 }, { wait: 2600 },
    // Wochenkonto einstellen: Vorschlagswerte stehen in den Feldern, Samstag hoch, Sonntag runter
    { go: "/kunde/ernaehrung/einstellungen" }, { wait: 500 },
    { scrollTo: '[data-testid="week-bank-settings"] fieldset:nth-of-type(2)', ms: 1400 }, { wait: 1800 },
    { run: async (page) => { await page.locator('[data-testid="bank-day-5"]').fill(""); } },
    { type: "2750", target: '[data-testid="bank-day-5"]' }, { wait: 500 },
    { run: async (page) => { await page.locator('[data-testid="bank-day-6"]').fill(""); } },
    { type: "1900", target: '[data-testid="bank-day-6"]' }, { wait: 400 },
    { run: async (page) => { await page.locator('[data-testid="bank-day-6"]').blur(); } }, { wait: 2200 },
    { tap: true, target: '[data-testid="bank-save"]' }, { wait: 1400 },
    { go: "/kunde/ernaehrung" }, { wait: 600 },
    { scrollTo: '[data-testid="week-bank"]', ms: 1400 }, { wait: 2200 },
    { scrollTo: '[data-testid="eyeball-card"]', ms: 1400 }, { wait: 500 },
    { tap: true, target: '[data-testid="eyeball-toggle"]' }, { wait: 700 },
    { eval: () => window.scrollTo({ top: 0, behavior: "smooth" }) }, { wait: 800 },
    { tap: true, target: '[data-testid="add-breakfast"]' }, { wait: 700 },
    { type: { de: "Banane", en: "banana", tr: "muz" }, target: "#diary-q" }, { wait: 1300 },
    { tap: true, target: 'dialog[open] ul > li:first-child button' }, { wait: 1000 },
    { type: "130", target: '[data-testid="eyeball-guess"] input' }, { wait: 500 },
    { tap: true, target: '[data-testid="eyeball-guess"] button' }, { wait: 2600 },
    { run: async (page) => { await page.keyboard.press("Escape"); } }, { wait: 600 },
    { scrollTo: '[data-testid="tracking-pause-form"]', ms: 1400 }, { wait: 400 },
    { tap: true, target: '[data-testid="tracking-pause-form"] summary' }, { wait: 900 },
    { scroll: 320, ms: 1400 }, { wait: 400 },
    { tap: true, target: '[data-testid="tracking-pause-form"] label:has(input[value="weigh"])' }, { wait: 600 },
    { tap: true, target: '[data-testid="pause-save"]' }, { wait: 1500 },
    { eval: () => window.scrollTo({ top: 0, behavior: "smooth" }) }, { wait: 2600 },
  ] },
  // Aufgeräumtes Menü: Gruppen aufklappen, „?“-Erklärung, Reihenfolge in den Einstellungen
  { id: "self-appMenu", feature: "appMenu", as: "self", device: "mobile", start: "/kunde", steps: [
    { eval: () => localStorage.removeItem("cw-nav-groups") }, { go: "/kunde" }, { wait: 900 },
    { tap: true, target: 'button[aria-controls="mobile-nav"]' }, { wait: 900 },
    { tap: true, target: '#mobile-nav [data-nav-group="health"] > button' }, { wait: 900 },
    { tap: true, target: '#mobile-nav [aria-controls^="nav-help--kunde-"]' }, { wait: 2600 },
    { tap: true, target: '#mobile-nav [data-nav-group="motivation"] > button' }, { wait: 1600 },
    { go: "/kunde/einstellungen#menue" }, { wait: 500 },
    { scrollTo: '[data-testid="nav-order"]', ms: 1800 }, { wait: 2200 },
  ] },
  // Training für jede Lage: Startoptionen, Reise-Modus, 15 Minuten mit „Gegen mein früheres Ich“
  { id: "self-trainingCompass", feature: "trainingCompass", as: "self", device: "mobile", start: "/kunde/training", prepare: prepareCompass, steps: [
    { wait: 1000 },
    { tap: true, nav: true, from: "/kunde/training", target: '[data-testid="open-compass"]' }, { wait: 1800 },
    { scrollTo: '[data-testid="compass-soreness"]', ms: 1500 }, { wait: 400 },
    { tap: true, target: '[data-testid="sore-chest"]' }, { wait: 300 }, { tap: true, target: '[data-testid="sore-chest"]' }, { wait: 900 },
    { scrollTo: '[data-testid="sore-learned"]', ms: 1200 }, { wait: 1800 },
    { scrollTo: '[data-testid="compass-time"]', ms: 1200 }, { wait: 2000 },
    { scrollTo: '[data-testid="compass-limits"]', ms: 1200 }, { wait: 1600 },
    { go: "/kunde/training/rekorde" }, { wait: 2600 },
    { go: "/kunde/training/mobility" }, { wait: 900 },
    { tap: true, target: '[data-testid="mobility-start-desk"]' }, { wait: 3200 },
  ] },
  { id: "self-everyday", feature: "everyday", as: "self", device: "mobile", start: "/kunde/alltag", prepare: prepareEveryday, steps: [
    { wait: 1800 },
    { scrollTo: '[data-testid="everyday-breathing"]', ms: 1200 }, { wait: 300 },
    { tap: true, target: '[data-testid="breath-start"]' }, { wait: 4200 },
    { scrollTo: '[data-testid="everyday-snacks"]', ms: 1200 }, { wait: 300 },
    { tap: true, target: '[data-testid="snack-now"]' }, { wait: 2600 },
    { scrollTo: '[data-testid="everyday-large"]', ms: 1200 }, { wait: 1200 },
    { tap: true, nav: true, from: "/kunde/alltag", target: '[data-testid="experiment-link"]' }, { wait: 1500 },
    { scrollTo: '[data-testid="experiment-list"]', ms: 1400 }, { wait: 2600 },
  ] },
  { id: "self-postureTimelapse", feature: "postureTimelapse", as: "self", device: "mobile", start: "/kunde/alltag", prepare: prepareEverydayMore, steps: [
    { wait: 1000 },
    { scrollTo: '[data-testid="posture-link"]', ms: 1200 }, { wait: 400 },
    { tap: true, nav: true, from: "/kunde/alltag", target: '[data-testid="posture-link"]' }, { wait: 1500 },
    { scrollTo: '[data-testid="posture-history"]', ms: 1400 }, { wait: 2200 },
    { go: "/kunde/fortschritt/zeitraffer" }, { wait: 6500 },
    { go: "/kunde/einstellungen#app-sperre" }, { wait: 800 },
    { scrollTo: '[data-testid="app-lock-settings"]', ms: 1200 }, { wait: 2200 },
  ] },
  { id: "self-together", feature: "together", as: "self", device: "mobile", start: "/kunde/liga", prepare: prepareTogether, steps: [
    { wait: 1200 },
    { scrollTo: '[data-testid="league-table"]', ms: 1400 }, { wait: 2600 },
    { go: "/kunde/trainingspartner" }, { wait: 1000 },
    { scrollTo: '[data-testid="partner-live"]', ms: 1200 }, { wait: 2600 },
    { tap: true, target: '[data-testid="partner-card"] button' }, { wait: 1600 },
    { go: "/kunde/coach-finden/quiz" }, { wait: 900 },
    { tap: true, target: '[data-testid="quiz-opt-fatLoss"]' }, { wait: 300 }, { tap: true, target: '[data-testid="quiz-next"]' }, { wait: 500 },
    { tap: true, target: '[data-testid="quiz-opt-online"]' }, { wait: 300 }, { tap: true, target: '[data-testid="quiz-next"]' }, { wait: 500 },
    { tap: true, target: '[data-testid="quiz-opt-de"]' }, { wait: 300 }, { tap: true, target: '[data-testid="quiz-next"]' }, { wait: 500 },
    { tap: true, target: '[data-testid="quiz-opt-100"]' }, { wait: 300 }, { tap: true, target: '[data-testid="quiz-next"]' }, { wait: 3200 },
  ] },
  { id: "self-deviceSwitch", feature: "deviceSwitch", as: "self", device: "mobile", start: "/login/qr", prepare: prepareDeviceSwitch, steps: [
    { wait: 2600 },
    { go: "/kunde/einstellungen" }, { wait: 700 },
    { scrollTo: '#neues-geraet', ms: 1400 }, { wait: 500 },
    { type: { de: "HANDY234", en: "HANDY234", tr: "HANDY234" }, target: '[data-testid="device-code-input"]' }, { wait: 400 },
    { tap: true, target: '#neues-geraet button[type="submit"]' }, { wait: 1800 },
    { tap: true, target: '[data-testid="device-approve"]' }, { wait: 2200 },
    { go: "/kunde/einstellungen" }, { wait: 700 },
    { scrollTo: '#newsletter', ms: 1400 }, { wait: 2600 },
  ] },
  { id: "self-wishes", feature: "wishes", as: "self", device: "mobile", start: "/kunde/wuensche", prepare: prepareWishes, steps: [
    { wait: 1000 },
    { type: { de: "Wasser-Zähler auf dem Startbildschirm", en: "Water counter on the home screen", tr: "Ana ekranda su sayacı" }, target: 'input[name="title"]' }, { wait: 400 },
    { tap: true, target: '[data-testid="wish-form"] button[type="submit"]' }, { wait: 1800 },
    { scrollTo: '[data-testid="wishes-open"]', ms: 1400 }, { wait: 600 },
    { tap: true, target: '[data-testid="wishes-open"] li:nth-child(2) button[aria-pressed]' }, { wait: 1600 },
    { scrollTo: '[data-testid="wishes-done"]', ms: 1400 }, { wait: 2600 },
  ] },
  { id: "self-gymTools", feature: "gymTools", as: "self", device: "mobile", start: startGymTools, steps: [
    { wait: 900 },
    { tap: true, target: '[data-testid="exercise-0"] [data-testid="warmup-open"]' }, { wait: 2200 },
    { tap: true, target: 'dialog[open] [data-testid="warmup-apply"]' }, { wait: 1400 },
    { scrollTo: '[data-testid="exercise-0"] [data-testid="machine-settings"]', ms: 1200 }, { wait: 1800 },
    { go: "/kunde/belohnungen" }, { wait: 900 },
    { scrollTo: '[data-testid="rewards-open"]', ms: 1400 }, { wait: 2600 },
    { go: "/kunde/training/karte" }, { wait: 900 },
    { scrollTo: '[data-testid="gym-card"]', ms: 1200 }, { wait: 2800 },
  ] },
  { id: "self-nutriTools", feature: "nutriTools", as: "self", device: "mobile", start: "/kunde/ernaehrung", prepare: prepareNutriTools, steps: [
    { wait: 1000 },
    { scrollTo: '[data-testid="tools-card"]', ms: 1200 }, { wait: 500 },
    { tap: true, nav: true, from: "/kunde/ernaehrung", target: '[data-testid="tools-card"]' }, { wait: 1500 },
    { scrollTo: '[data-testid="macro-puzzle"]', ms: 1200 }, { wait: 1800 },
    { scrollTo: '[data-testid="swap-list"]', ms: 1200 }, { wait: 1800 },
    { go: "/kunde/ernaehrung/vorrat" }, { wait: 2200 },
    { go: "/kunde/ernaehrung/heisshunger" }, { wait: 1200 },
    { tap: true, target: '[data-testid="sos-start"]' }, { wait: 2600 },
    { scrollTo: '[data-testid="sos-pattern"]', ms: 1200 }, { wait: 2000 },
  ] },
  { id: "self-nutriExtra", feature: "nutriExtra", as: "self", device: "mobile", start: startNutriExtra, steps: [
    { wait: 1200 },
    { scrollTo: '[data-testid="duel-result"]', ms: 1400 }, { wait: 2600 },
    { go: "/kunde/ernaehrung/protein" }, { wait: 1200 },
    { scrollTo: '[data-testid="protein-boosts"]', ms: 1200 }, { wait: 2200 },
    { go: "/kunde/ernaehrung/koffein" }, { wait: 1800 },
    { scrollTo: '[data-testid="caffeine-chart"]', ms: 1200 }, { wait: 2400 },
  ] },
  { id: "self-insights", feature: "insights", as: "self", device: "mobile", start: "/kunde", prepare: prepareInsights, steps: [
    { wait: 1200 },
    { tap: true, nav: true, from: "/kunde", target: '[data-testid="capsule-banner"]' }, { wait: 1500 },
    { scrollTo: '[data-testid="insight-plateau"]', ms: 1600 }, { wait: 2600 },
    { scrollTo: '[data-testid="clothing-goal"]', ms: 1400 }, { wait: 700 },
    { tap: true, target: '[data-testid="fit-tight"]' }, { wait: 1600 },
    { scrollTo: '[data-testid="time-capsule"]', ms: 1400 }, { wait: 500 },
    { tap: true, target: '[data-testid="capsule-open"]' }, { wait: 3200 },
  ] },
  // Coach-Einblicke: Kapazitäts-Planer (Stunden ändern), Plan-Wirksamkeit, Klienten-Zwillinge in der Kundenakte
  { id: "coach-coachInsights", feature: "coachInsights", as: "coach", device: "desktop", start: "/app/coach-einblicke", prepare: prepareCoachInsights, steps: [
    { eval: () => localStorage.removeItem("cw-capacity") }, { go: "/app/coach-einblicke" }, { wait: 1200 },
    { hover: true, target: '[data-testid="capacity-result"]' }, { wait: 1400 },
    { run: async (page) => { const i = page.locator('[data-testid="capacity-planner"] input').nth(3); await i.fill("8"); } }, { wait: 1800 },
    { scrollTo: '[data-testid="plan-effects"]', ms: 1600 }, { wait: 2200 },
    { go: "/app/kunden/{client}" }, { wait: 900 },
    { scrollTo: '[data-testid="client-twins"]', ms: 1800 }, { wait: 2600 },
  ] },
  // Zielvertrag und Ergebnis-Siegel: Vertrag in der Kundenakte, Siegel-Einstellung, Siegel auf der Coach-Website
  { id: "coach-goalContract", feature: "goalContract", as: "coach", device: "desktop", start: "/app/kunden/{client}/zielvertrag", prepare: prepareCoachInsights, steps: [
    { wait: 1200 },
    { hover: true, target: '[data-testid="milestone-reached"]' }, { wait: 1600 },
    { scroll: 300, ms: 1400 }, { wait: 1600 },
    { go: "/app/website" }, { wait: 800 },
    { scrollTo: 'input[name="show_results_seal"]', ms: 1800 }, { wait: 2200 },
    { go: "/coach/demo-coaching" }, { wait: 800 },
    { scrollTo: '[data-testid="results-seal"]', ms: 1800 }, { wait: 2600 },
  ] },
  // Coach-Werkzeuge: Heute-Liste, Fragen-Kiste, Klienten-Gedächtnis, Antwortzeit-Ampel
  { id: "coach-coachDay", feature: "coachDay", as: "coach", device: "desktop", start: "/app", prepare: prepareCoachTools, steps: [
    { wait: 800 },
    { scrollTo: '[data-testid="today-list"]', ms: 1600 }, { wait: 2400 },
    { go: "/app/kunden/{client}" }, { wait: 900 },
    { scrollTo: '[data-testid="coach-questions"]', ms: 1400 }, { wait: 2600 },
    { scrollTo: '[data-testid="client-memory"]', ms: 1400 }, { wait: 2200 },
    { go: "/app/nachrichten" }, { wait: 800 },
    { hover: true, target: '[data-testid="reply-light"]' }, { wait: 2200 },
  ] },
  // Plan-Warnungen im Editor, Abschluss-Bericht, Paketpreis-Rechner, Kalender-Abo
  { id: "coach-coachPlans", feature: "coachPlans", as: "coach", device: "desktop", start: "/app/training", prepare: prepareCoachTools, steps: [
    { run: async (page) => { if (lenaProgramId) await page.goto(page.url().split("/app/")[0] + "/app/training/" + lenaProgramId); } }, { wait: 1200 },
    { hover: true, target: '[data-testid="plan-warnings"]' }, { wait: 2400 },
    { go: "/app/kunden/{client}/abschluss" }, { wait: 900 },
    { scrollTo: '[data-testid="maintenance-plan"]', ms: 1600 }, { wait: 2400 },
    { go: "/app/coach-einblicke/paketrechner" }, { wait: 900 },
    { run: async (page) => { await page.locator('[data-testid="price-hoursPerWeek"]').fill("15"); } }, { wait: 2000 },
    { go: "/app/kalender" }, { wait: 600 },
    { scrollTo: '[data-testid="calendar-feed"]', ms: 1400 }, { wait: 1800 },
  ] },
  // Check-in-Schnellmodus (Tastatur, Baustein ohne Senden), Kunden-Vergleich, Tipp-Karten
  { id: "coach-coachSpeed", feature: "coachSpeed", as: "coach", device: "desktop", start: "/app/check-ins/schnell", prepare: prepareCoachSpeed, steps: [
    { wait: 1200 },
    { run: async (page) => { await page.keyboard.press("?"); } }, { wait: 2200 },
    { run: async (page) => { await page.keyboard.press("?"); await page.keyboard.press("1"); } }, { wait: 2200 },
    { run: async (page) => { await page.goto(page.url().split("/app/")[0] + "/app/kunden/vergleich?" + compareQuery); } }, { wait: 1200 },
    { hover: true, target: '[data-testid="compare-table"] tbody tr:nth-child(2)' }, { wait: 2400 },
    { go: "/app/tipp-karten" }, { wait: 900 },
    { tap: true, target: 'main button.rounded-full >> nth=1' }, { wait: 1800 },
    { tap: true, target: 'main [role="radio"] >> nth=1' }, { wait: 2600 },
  ] },
  // Sammel-Planwechsel (ohne Absenden), Zufriedenheits-Puls und Bewertungs-Anfragen
  { id: "coach-coachFeedback", feature: "coachFeedback", as: "coach", device: "desktop", start: "/app/training/sammelwechsel", prepare: prepareCoachS3, steps: [
    { wait: 1400 },
    { hover: true, target: '[data-testid="bulk-clients"] li:nth-child(2)' }, { wait: 900 },
    { run: async (page) => { await page.locator('[data-testid="bulk-to"]').selectOption({ index: 1 }); } }, { wait: 800 },
    { hover: true, target: '[data-testid="bulk-summary"]' }, { wait: 2400 },
    { go: "/app/kundenbindung?tab=pulse" }, { wait: 1200 },
    { hover: true, target: '[data-testid="pulse-stats"]' }, { wait: 2000 },
    { scrollTo: '[data-testid="pulse-recent"]', ms: 1400 }, { wait: 2400 },
    { scrollTo: '[data-testid="review-log"]', ms: 1400 }, { wait: 2400 },
  ] },
  // Warteliste, Kunden werben Kunden, Erfolgs-Galerie und Warteliste auf der Coach-Website
  { id: "coach-siteGrowth", feature: "siteGrowth", as: "coach", device: "desktop", start: "/app/warteliste", prepare: prepareCoachGrowth, steps: [
    { wait: 1200 },
    { hover: true, target: '[data-testid="waitlist-list"] li:first-child [data-testid="waitlist-offer"]' }, { wait: 2000 },
    { go: "/app/kunden-werben" }, { wait: 900 },
    { scrollTo: '[data-testid="referral-list"]', ms: 1400 }, { wait: 2200 },
    { go: "/coach/demo-coaching" }, { wait: 900 },
    { scrollTo: '[data-testid="site-gallery"]', ms: 1800 }, { wait: 2400 },
    { scrollTo: '[data-testid="site-waitlist"]', ms: 1400 }, { wait: 2400 },
  ] },
  { id: "self-habitPlans", feature: "habitPlans", as: "self", device: "mobile", start: "/kunde/gewohnheiten", prepare: prepareHabitPlans, steps: [
    { wait: 1500 },
    { scrollTo: '[data-testid="client-habits"]', ms: 1400 }, { wait: 1200 },
    { tap: true, target: '[data-testid="client-habits"] > li:first-child button[aria-pressed]' }, { wait: 1200 },
    { eval: () => window.scrollTo({ top: 0, behavior: "smooth" }) }, { wait: 2400 },
    { scrollTo: '[data-testid="client-habits"] > li:nth-child(2) [data-testid="habit-plan"]', ms: 1400 }, { wait: 500 },
    { tap: true, target: '[data-testid="client-habits"] > li:nth-child(2) [data-testid="habit-plan-open"]' }, { wait: 2800 },
  ] },
  { id: "self-nutriLabel", feature: "nutriLabel", as: "self", device: "mobile", start: "/kunde/ernaehrung/etikett", prepare: prepareSNutrition, steps: [
    { wait: 1200 },
    { run: async (page, locale) => { await page.locator('[data-testid="label-file"]').setInputFiles(`scripts/videos/assets/label-${locale ?? "de"}.png`); } },
    { run: async (page) => { await page.locator('[data-testid="label-form"]').waitFor({ timeout: 90_000 }); } }, { wait: 1200 },
    { scrollTo: '[data-testid="label-form"]', ms: 1400 }, { wait: 1600 },
    { run: async (page, locale) => { await page.locator('[data-testid="label-name"]').pressSequentially({ de: "Skyr Natur", en: "Plain skyr", tr: "Sade skyr" }[locale ?? "de"], { delay: 70 }); } }, { wait: 600 },
    { tap: true, target: '[data-testid="label-save"]' }, { wait: 2200 },
    { go: "/kunde/ernaehrung/rezepte" }, { wait: 1400 },
    { scrollTo: '[data-testid="recipe-list"]', ms: 1400 }, { wait: 800 },
    { tap: true, nav: true, from: "/kunde/ernaehrung/rezepte", target: '[data-testid="recipe-list"] li:first-child a' }, { wait: 2400 },
    { go: "/kunde/ernaehrung/protein-preis" }, { wait: 1000 },
    { scrollTo: '[data-testid="price-ranking"]', ms: 1400 }, { wait: 2400 },
    { go: "/kunde/ernaehrung/rund-ums-training" }, { wait: 1000 },
    { scrollTo: '[data-testid="window-post"]', ms: 1400 }, { wait: 2600 },
  ] },
  { id: "self-familyDevices", feature: "familyDevices", as: "self", device: "mobile", start: "/kunde/fortschritt/familie", prepare: prepareSAll, steps: [
    { wait: 1000 },
    { type: { de: "Oma", en: "Grandma", tr: "Babaannem" }, target: '[data-testid="family-label"]' }, { wait: 300 },
    { type: { de: "Jana", en: "Jana", tr: "Jana" }, target: '[data-testid="family-name"]' }, { wait: 300 },
    { tap: true, target: '[data-testid="family-stat-weight"]' }, { wait: 500 },
    { tap: true, target: '[data-testid="family-create"]' }, { wait: 2400 },
    { scrollTo: '[data-testid="family-links"]', ms: 1400 }, { wait: 1600 },
    { run: async (page) => { await page.goto(page.url().split("/kunde/")[0] + familyPath); } }, { wait: 1800 },
    { scrollTo: 'main section:last-of-type', ms: 1400 }, { wait: 2000 },
    { go: "/kunde/einstellungen" }, { wait: 700 },
    { scrollTo: '#geraete', ms: 1600 }, { wait: 2800 },
  ] },
  { id: "self-offlineTraining", feature: "offlineTraining", as: "client", device: "mobile", start: "/kunde/training", prepare: prepareSTraining, steps: [
    { eval: () => Promise.all(["cw-workouts", "cw-offline-plan"].map((n) => new Promise((r) => { const q = indexedDB.deleteDatabase(n); q.onsuccess = q.onerror = q.onblocked = () => r(null); }))) },
    { go: "/kunde/training" }, { wait: 1500 },
    { scrollTo: '[data-testid="deload-suggest"]', ms: 1400 }, { wait: 2600 },
    { scrollTo: '[data-testid="offline-prepare"]', ms: 1600 }, { wait: 500 },
    { tap: true, target: '[data-testid="offline-save"]' }, { wait: 3500 },
    { run: async (page) => {
      // Aufnahme: navigator.onLine folgt setOffline nicht in jedem Kontext → für diese Seiten per Init-Skript nachstellen
      await page.context().addInitScript(() => { if (sessionStorage.getItem("cw-fake-offline")) Object.defineProperty(navigator, "onLine", { get: () => false }); });
      await page.evaluate(() => sessionStorage.setItem("cw-fake-offline", "1"));
      await page.context().setOffline(true);
      await page.goto(page.url().split("/kunde/")[0] + "/kunde/training").catch(() => {});
      await page.locator('[data-testid="offline-trainer"]').waitFor({ timeout: 15_000 });
    } }, { wait: 2200 },
    { tap: true, target: '[data-testid="offline-start"]' }, { wait: 2500 },
    { tap: true, target: 'main ol > li ul button[aria-pressed="false"]' }, { wait: 2000 },
    { run: async (page) => { await page.evaluate(() => sessionStorage.removeItem("cw-fake-offline")); await page.context().setOffline(false); } }, { wait: 1500 },
    { go: "/kunde/training/zeiten" }, { wait: 2400 },
    { go: "/kunde/gewohnheiten" }, { wait: 600 },
    { scrollTo: '[data-testid="joker"]', ms: 1400 }, { wait: 800 },
    { tap: true, target: '[data-testid="joker"] button' }, { wait: 2600 },
  ] },
  { id: "self-trainingModes", feature: "trainingModes", as: "client", device: "mobile", start: "/kunde/training", prepare: clearOpenSessions, steps: [
    { eval: () => { localStorage.removeItem("cw-ghost-weeks"); localStorage.removeItem("cw-travel-equipment"); } }, { go: "/kunde/training" }, { wait: 800 },
    { tap: true, target: '[data-testid="start-options"] summary' }, { wait: 900 },
    { scrollTo: '[data-testid="travel-mode"]', ms: 1400 }, { wait: 500 },
    { tap: true, target: '[data-testid="travel-band"]' }, { wait: 700 },
    { tap: true, nav: true, from: "/kunde/training", target: '[data-testid="start-travel"]' }, { wait: 3000 },
    { run: async (page) => { await page.goto(page.url().split("/kunde/")[0] + "/kunde/training"); } }, { wait: 500 },
    { tap: true, target: '[data-testid="start-options"] summary' }, { wait: 700 },
    { tap: true, nav: true, from: "/kunde/training", target: '[data-testid="start-short"]' }, { wait: 1800 },
    { tap: true, target: '[data-testid="ghost-4"]' }, { wait: 900 },
    { tap: true, target: 'main ol > li ul button[aria-pressed="false"]' }, { wait: 2600 },
  ] },
  { id: "self-mealPhotos", feature: "mealPhotos", as: "self", device: "mobile", start: "/kunde/ernaehrung", steps: [
    { scroll: 360, ms: 1600 }, { wait: 500 },
    { hover: true, target: 'main [data-testid="slot-lunch"] button:has(svg.lucide-camera)' }, { wait: 500 },
    { tap: true, target: 'main [data-testid="slot-lunch"] [data-testid="meal-photo-strip"] button' }, { wait: 2600 },
    { tap: true, target: 'dialog[open] button[aria-label]:has(svg.lucide-x)' }, { wait: 800 },
  ] },
  { id: "self-trainingTools", feature: "trainingTools", as: "self", device: "mobile", start: prepareSelfWorkout, steps: [
    { eval: "localStorage.setItem('cw-interval-timer', JSON.stringify({ config: { mode: 'tabata', rounds: 8, intervalSec: 60, durationSec: 240, workSec: 20, restSec: 10, prepareSec: 3 }, sound: false }))" },
    { wait: 600 },
    { tap: true, target: '[data-testid="exercise-0"] [data-testid="plates-open"]' }, { wait: 1800 },
    { tap: true, target: 'dialog[open] [data-testid="plates-use"]' }, { wait: 700 },
    { tap: true, target: '[data-testid="exercise-1"] [data-testid="swap-open"]' }, { wait: 1800 },
    { tap: true, target: 'dialog[open] [data-testid="swap-sheet"] ul button' }, { wait: 1000 },
    { tap: true, target: '[data-testid="tracker-timer"]' }, { wait: 900 },
    { tap: true, target: 'dialog[open] [data-testid="timer-start"]' }, { wait: 7500 },
  ] },
  // Übersicht mit Planwoche → GPX-Datei wählen (Karte erscheint) → speichern → Karte, Höhenprofil, Splits
  { id: "self-running", feature: "running", as: "self", device: "mobile", start: "/kunde/laufen", prepare: (l) => prepareRunning(l, "self"), steps: [
    { wait: 900 }, { scroll: 420, ms: 2000 }, { wait: 600 },
    { go: "/kunde/laufen/neu?gpx=1" }, { wait: 700 },
    { run: async (page) => { await page.getByTestId("gpx-input").setInputFiles("tests/fixtures/lauf-beispiel.gpx"); await page.getByTestId("run-map").waitFor(); await new Promise((r) => setTimeout(r, 2200)); } },
    { scroll: 560, ms: 2000 }, { wait: 400 },
    { tap: true, nav: true, from: "/kunde/laufen/neu", target: 'main [data-testid="run-log-form"] button[type="submit"]' }, { wait: 2600 },
    { scroll: 460, ms: 2000 }, { wait: 700 }, { scroll: 520, ms: 2000 }, { wait: 600 },
  ] },
  { id: "self-photos", feature: "photos", as: "self", device: "mobile", start: preparePosePhoto, camera: true, steps: [
    { scroll: 520, ms: 1800 }, { wait: 400 },
    { tap: true, target: 'main [data-testid="pose-open"]' }, { wait: 2600 },
    { tap: true, target: 'dialog[open] [data-testid="pose-capture"]' }, { wait: 5800 },
    { tap: true, target: 'dialog[open] [data-testid="pose-save"]' }, { wait: 2400 },
    { scroll: 360, ms: 1600 },
  ] },
  // Tagebuch mit Vorschlag und Ruhetag-Ziel → Vorschlag übernehmen → Fastentimer → Supplements abhaken
  { id: "self-nutritionGoals", feature: "nutritionGoals", as: "self", device: "mobile", start: "/kunde/ernaehrung", prepare: (l) => prepareNutritionGoals(l, "self"), steps: [
    { wait: 900 },
    { tap: true, target: 'main [data-testid="target-accept"]' }, { wait: 1500 },
    { tap: true, nav: true, from: "/kunde/ernaehrung", target: 'main a[href="/kunde/ernaehrung/fasten"]' }, { wait: 2600 },
    { scroll: 380, ms: 1600 }, { wait: 500 },
    { go: "/kunde/ernaehrung/supplements" }, { wait: 700 },
    { tap: true, target: 'main [data-testid="supplement-checklist"] button[aria-checked="false"]' }, { wait: 900 },
    { tap: true, target: 'main [data-testid="supplement-checklist"] button[aria-checked="false"]' }, { wait: 1200 },
  ] },
  { id: "self-shopping", feature: "shopping", as: "self", device: "mobile", start: "/kunde/ernaehrung", prepare: (l) => prepareShopping(l, "self"), steps: [
    { wait: 700 },
    { tap: true, nav: true, from: "/kunde/ernaehrung", target: 'main a[href="/kunde/ernaehrung/einkaufsliste"]' }, { wait: 1200 },
    { tap: true, target: 'main button[aria-pressed]:has-text("5")' }, { wait: 900 },
    { scroll: 330, ms: 1500 }, { wait: 400 },
    { tap: true, target: 'main [data-testid="shop-item"] >> nth=0' }, { wait: 450 },
    { tap: true, target: 'main [data-testid="shop-item"] >> nth=1' }, { wait: 450 },
    { tap: true, target: 'main [data-testid="shop-item"] >> nth=2' }, { wait: 900 },
    { scroll: 1400, ms: 2600 }, { wait: 400 },
    { type: { de: "Spülmittel", en: "Dish soap", tr: "Deterjan" }, target: 'main form input' }, { wait: 500 },
    { tap: true, target: 'main form button[type=submit]' }, { wait: 1400 },
  ] },
  { id: "self-passkey", feature: "passkey", as: "self", device: "mobile", start: "/kunde/einstellungen", prepare: resetPasskeys, setup: passkeyDevice, steps: [
    { run: async (page) => { await page.evaluate(() => { const el = document.getElementById("passkeys"); scrollTo({ top: el.getBoundingClientRect().top + scrollY - 80, behavior: "smooth" }); }); await new Promise((r) => setTimeout(r, 1400)); } },
    { wait: 500 },
    { tap: true, target: '[data-testid="passkey-add"]' }, { wait: 2200 },
    // Abmelden (nur Cookies dieser Aufnahme) und mit Face ID wieder anmelden
    { run: async (page) => { await page.context().clearCookies({ name: /^sb-/ }); await page.goto("/login"); } }, { wait: 900 },
    { tap: true, nav: true, from: "/login", target: '[data-testid="passkey-login-button"]' }, { wait: 1000 },
  ] },
  // Speisekarte fotografieren → Wunsch „Viel Eiweiß“ → passende Gerichte → eintragen
  { id: "self-menuScan", feature: "menuScan", as: "self", device: "mobile", start: "/kunde/ernaehrung", prepare: (l) => prepareMenu(l, "self"), steps: menuSteps },
  { id: "coach-menuScan", feature: "menuScan", as: "client", device: "mobile", start: "/kunde/ernaehrung", prepare: (l) => prepareMenu(l, "client"), steps: menuSteps },
  // Kühlschrank fotografieren → Wunsch „Viel Eiweiß“ → Rezepte mit Zutaten und Zubereitung → eintragen
  { id: "self-fridge", feature: "fridge", as: "self", device: "mobile", start: "/kunde/ernaehrung", prepare: (l) => prepareFridge(l, "self"), steps: fridgeSteps },
  { id: "coach-fridge", feature: "fridge", as: "client", device: "mobile", start: "/kunde/ernaehrung", prepare: (l) => prepareFridge(l, "client"), steps: fridgeSteps },
  { id: "self-coachFinder", feature: "coachFinder", as: "self", device: "mobile", start: "/kunde/coach-finden", steps: [
    { wait: 600 },
    { tap: true, nav: true, from: "/kunde/coach-finden", target: 'main a[href^="/kunde/coach-finden/"]' }, { wait: 900 },
    { scroll: 520, ms: 2200 }, { wait: 600 }, { scroll: 520, ms: 2200 },
  ] },
];

// Abläufe der Funktionsvideos. Ziele werden über href/Attribute gewählt, damit dieselben Schritte in jeder Sprache laufen.
// id = <weg>-<funktion>; die Funktion entspricht den Karten der Startseite (marketing.features / marketing.featuresSelf).
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { berlinDay, localizeNutrition, resetTodayBreakfast, selfClient } from "../help/nutrition-demo.mjs";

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

/** Ernährungstagebuch: Frühstück von heute leeren und Lebensmittelnamen auf die Aufnahmesprache umstellen (nur lokal). */
async function resetNutrition(locale) {
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const me = await selfClient(sb, cfg.self.email);
  await resetTodayBreakfast(sb, me.id, berlinDay());
  await localizeNutrition(sb, me.id, locale);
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

export const CLIPS = [
  // ---- Coaches (Desktop) ----
  { id: "coach-clients", feature: "clients", as: "coach", device: "desktop", start: "/app/kunden", steps: [
    { hover: true, target: 'main a[href="/app/kunden/neu"]' }, { wait: 500 },
    { tap: true, nav: true, from: "/app/kunden", target: 'main a[href="/app/kunden/{client}"]' }, { wait: 900 },
    { scroll: 520, ms: 2200 }, { wait: 900 }, { scroll: -260, ms: 1400 },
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
  { id: "coach-nutrition", feature: "nutrition", as: "coach", device: "desktop", start: "/app/ernaehrung", steps: [
    { tap: true, nav: true, from: "/app/ernaehrung", target: 'main a[href^="/app/ernaehrung/"][href*="-"]' }, { wait: 900 },
    { scroll: 520, ms: 2200 }, { wait: 800 }, { scroll: 520, ms: 2200 },
  ] },
  { id: "coach-mealPhotos", feature: "mealPhotos", as: "coach", device: "desktop", start: "/app/kunden/{client}", steps: [
    { tap: true, nav: true, from: "/app/kunden/{client}", target: 'main a[href="/app/kunden/{client}/mahlzeitenfotos"]' }, { wait: 1200 },
    { scroll: 420, ms: 2200 }, { wait: 900 },
    { hover: true, target: 'main textarea[name="body"]' }, { wait: 600 }, { scroll: 420, ms: 2000 },
  ] },
  { id: "coach-privacy", feature: "privacy", as: "coach", device: "desktop", start: "/app/datenschutz", steps: [
    { scroll: 400, ms: 2000 }, { wait: 600 },
    { tap: true, nav: true, from: "/app/datenschutz", target: 'aside a[href="/app/team"]' }, { wait: 900 },
    { scroll: 400, ms: 2000 },
  ] },
  { id: "coach-communication", feature: "communication", as: "coach", device: "desktop", start: "/app/nachrichten", steps: [
    { hover: true, target: 'a[href="/app/nachrichten/rundnachrichten"]' }, { wait: 300 },
    { tap: true, nav: true, from: "/app/nachrichten", target: 'a[href="/app/nachrichten/rundnachrichten"]' }, { wait: 800 },
    { hover: true, target: 'main select[name="audience"]' }, { wait: 500 },
    { scroll: 480, ms: 2000 }, { wait: 700 },
    { go: "/app/community/{space}" }, { wait: 500 },
    { scroll: 620, ms: 2600 }, { wait: 900 }, { scroll: 560, ms: 2200 },
  ] },
  // ---- Selbst-Tracker (Smartphone) ----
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
  // Neues Tagebuch: Plus am Frühstück, Suche beim Tippen (Grunddatenbank), Ein-Tipp-Plus, dann Wochenauswertung
  { id: "self-nutrition", feature: "nutrition", as: "self", device: "mobile", start: "/kunde/ernaehrung", prepare: resetNutrition, steps: [
    { wait: 700 },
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
  { id: "self-mealPhotos", feature: "mealPhotos", as: "self", device: "mobile", start: "/kunde/ernaehrung", steps: [
    { scroll: 360, ms: 1600 }, { wait: 500 },
    { hover: true, target: 'main [data-testid="slot-lunch"] button:has(svg.lucide-camera)' }, { wait: 500 },
    { tap: true, target: 'main [data-testid="slot-lunch"] [data-testid="meal-photo-strip"] button' }, { wait: 2600 },
    { tap: true, target: 'dialog[open] button[aria-label]:has(svg.lucide-x)' }, { wait: 800 },
  ] },
  { id: "self-coachFinder", feature: "coachFinder", as: "self", device: "mobile", start: "/kunde/coach-finden", steps: [
    { wait: 600 },
    { tap: true, nav: true, from: "/kunde/coach-finden", target: 'main a[href^="/kunde/coach-finden/"]' }, { wait: 900 },
    { scroll: 520, ms: 2200 }, { wait: 600 }, { scroll: 520, ms: 2200 },
  ] },
];

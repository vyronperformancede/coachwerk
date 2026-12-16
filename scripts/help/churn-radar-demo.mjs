// Beispieldaten fürs Abbruch-Radar (Hilfe-Screenshots, Funktionsvideos): fiktive Kunden mit typischen Warnsignalen
// in der Demo-Organisation. Nur lokal, wiederholbar (feste IDs, alte Beispieldaten werden ersetzt).
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();
const dayAgo = (d) => new Date(Date.now() - d * DAY).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

// Zusätzliche fiktive Kunden (ohne App-Zugang)
const KAI = "c4a2d0e1-0000-4000-8000-00000000ca01";
const NORA = "c4a2d0e1-0000-4000-8000-00000000ca02";
const TITLES = { de: "Wochen-Check-in", en: "Weekly check-in", tr: "Haftalık check-in" };
const QUESTIONS = [{ id: "q1", type: "text", label: "Wie lief deine Woche?" }];

/**
 * Tom: lange inaktiv, Check-ins ausgelassen, Training eingebrochen. Nora: Stimmung gesunken, Zahlung fehlgeschlagen.
 * Kai: seit dem Start nie in der App, ein Check-in offen. Lena bleibt aktiv (kein Risiko).
 * Toms Profilsprache = Aufnahmesprache, damit der Nachrichtenvorschlag zur Sprache passt.
 */
export async function seedChurnRadar(sb, { org, locale = "de" }) {
  const owner = must(await sb.from("organization_members").select("id, user_id").eq("organization_id", org).eq("role", "owner").limit(1).single(), "Inhaber");
  const tom = must(await sb.from("clients").select("id, user_id").eq("organization_id", org).eq("first_name", "Tom").single(), "Tom");
  const lena = must(await sb.from("clients").select("id").eq("organization_id", org).eq("first_name", "Lena").single(), "Lena");

  // Kai und Nora (fiktiv, ohne Konto) neu anlegen
  await sb.from("clients").delete().in("id", [KAI, NORA]);
  must(await sb.from("clients").insert([
    { id: KAI, organization_id: org, first_name: "Kai", last_name: "Neumann", status: "active", is_demo: true, created_at: ago(20), coaching_start: dayAgo(20) },
    { id: NORA, organization_id: org, first_name: "Nora", last_name: "Schmidt", status: "active", is_demo: true, created_at: ago(70), coaching_start: dayAgo(70) },
  ]), "Kai/Nora");
  must(await sb.from("coach_client_assignments").insert([KAI, NORA].map((c) => ({ organization_id: org, client_id: c, member_id: owner.id }))), "Zuordnung");
  must(await sb.from("checkins").insert({ organization_id: org, client_id: KAI, title: TITLES[locale] ?? TITLES.de, questions: QUESTIONS, due_date: dayAgo(6), status: "open" }), "Check-in Kai");

  // Tom: Training früher regelmäßig, seit über zwei Wochen nichts; zwei offene Check-ins
  await sb.from("workout_sessions").delete().eq("client_id", tom.id);
  must(await sb.from("workout_sessions").insert([16, 18, 21, 23, 25, 28, 30, 32, 35, 38].map((d) => ({
    id: randomUUID(), organization_id: org, client_id: tom.id, title: "Ganzkörper A", status: "completed", started_at: ago(d), finished_at: ago(d - 0.04),
  }))), "Trainings Tom");
  await sb.from("checkins").delete().eq("client_id", tom.id);
  must(await sb.from("checkins").insert([3, 10, 17].map((d, i) => ({
    organization_id: org, client_id: tom.id, title: TITLES[locale] ?? TITLES.de, questions: QUESTIONS, due_date: dayAgo(d), status: i < 2 ? "open" : "submitted",
  }))), "Check-ins Tom");

  // Nora: Stimmung zuletzt deutlich schlechter, eine Zahlung fehlgeschlagen
  must(await sb.from("daily_checks").insert([
    ...[1, 2, 4].map((d) => ({ organization_id: org, client_id: NORA, log_date: dayAgo(d), mood: 2, energy: 3 })),
    ...[9, 12, 15, 18].map((d) => ({ organization_id: org, client_id: NORA, log_date: dayAgo(d), mood: 4, energy: 4 })),
  ]), "Tagesform Nora");
  must(await sb.from("coaching_payments").insert({ organization_id: org, client_id: NORA, description: "Coaching", amount_cents: 14900, status: "failed", due_date: dayAgo(6) }), "Zahlung Nora");

  // Aktivitätszeitpunkte zuletzt setzen (Trigger setzen sie beim Einfügen auf jetzt)
  await sb.from("clients").update({ last_activity_at: ago(16) }).eq("id", tom.id);
  await sb.from("clients").update({ last_activity_at: null }).eq("id", KAI);
  await sb.from("clients").update({ last_activity_at: ago(2) }).eq("id", NORA);
  await sb.from("clients").update({ last_activity_at: ago(0.1) }).eq("id", lena.id);

  // Frühere Nachrichten des Coaches an Tom entfernen (sonst gilt er als „angesprochen“), Sprache setzen
  const conv = (await sb.from("conversations").select("id").eq("client_id", tom.id).eq("kind", "direct").maybeSingle()).data;
  if (conv) await sb.from("messages").delete().eq("conversation_id", conv.id).eq("sender_id", owner.user_id).gte("created_at", ago(8));
  if (tom.user_id) await sb.from("profiles").update({ locale }).eq("id", tom.user_id);
  return { tom: tom.id, kai: KAI, nora: NORA };
}

/** Sprache des Nachrichtenvorschlags für Tom (Profilsprache) auf die Aufnahmesprache stellen. */
export async function localizeChurnRadar(sb, org, locale) {
  const tom = (await sb.from("clients").select("user_id").eq("organization_id", org).eq("first_name", "Tom").single()).data;
  if (tom?.user_id) await sb.from("profiles").update({ locale }).eq("id", tom.user_id);
}

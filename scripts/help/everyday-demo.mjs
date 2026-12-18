// Beispieldaten für „Alltag“ (Bewegungs-Snacks, Selbstversuche) für Hilfe-Screenshots und Funktionsvideos; nur lokal, fiktiv.
import { berlinDay } from "./nutrition-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const plus = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const T = {
  bed: { de: ["Früher ins Bett", "Jeden Abend 30 Minuten früher ins Bett, Handy bleibt in der Küche."], en: ["Earlier to bed", "Every evening 30 minutes earlier to bed, phone stays in the kitchen."], tr: ["Daha erken yatmak", "Her akşam 30 dakika erken yatmak, telefon mutfakta kalıyor."] },
  water: { de: ["Wasserflasche am Schreibtisch", "Eine 1-Liter-Flasche steht immer neben der Tastatur."], en: ["Water bottle on the desk", "A 1-litre bottle always stands next to the keyboard."], tr: ["Masada su şişesi", "1 litrelik bir şişe her zaman klavyenin yanında duruyor."] },
};

export async function seedEveryday(admin, { org, clientId, locale = "de" }) {
  const today = berlinDay(0);
  must(await admin.from("move_snack_settings").upsert({ client_id: clientId, organization_id: org, enabled: true, from_hour: 9, to_hour: 17, every_min: 60, weekdays_only: true }, { onConflict: "client_id" }), "snacks");
  must(await admin.from("self_experiments").delete().eq("client_id", clientId), "clear");
  const bedStart = plus(today, -16);
  must(await admin.from("self_experiments").insert([
    { id: crypto.randomUUID(), organization_id: org, client_id: clientId, title: T.bed[locale][0], change_text: T.bed[locale][1], metric: "sleep", start_date: bedStart, days: 14 },
    { id: crypto.randomUUID(), organization_id: org, client_id: clientId, title: T.water[locale][0], change_text: T.water[locale][1], metric: "mood", start_date: plus(today, -5), days: 14 },
  ]), "experiments");
  // Schlafqualität im Versuchszeitraum etwas besser, damit das Ergebnis sichtbar ist
  for (let i = 0; i < 14; i++) {
    const d = plus(bedStart, i);
    must(await admin.from("daily_checks").update({ sleep: i % 4 === 0 ? 4 : 5 }).eq("client_id", clientId).eq("log_date", d), "sleep");
  }
}

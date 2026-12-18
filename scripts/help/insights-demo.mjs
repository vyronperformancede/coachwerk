// Beispieldaten für Einblicke (Zusammenhänge, Plateau-Detektiv, Kleidungs-Ziel, Zeitkapsel)
// für Hilfe-Screenshots und Funktionsvideos; nur lokal, fiktiv.
import { randomUUID } from "node:crypto";
import { berlinDay } from "./nutrition-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const MARK = "demo-insights";
const isWeekend = (iso) => { const w = new Date(`${iso}T12:00:00Z`).getUTCDay(); return w === 0 || w === 6; };

const TEXT = {
  de: { item: "Tagessumme", jeans: "Lieblingsjeans Größe 30", capsule: "Hey du! Vor 12 Wochen hast du angefangen, weil du dich wieder stark fühlen wolltest. Schau, wie weit du gekommen bist. Bleib dran!" },
  en: { item: "Daily total", jeans: "Favourite jeans size 30", capsule: "Hey you! 12 weeks ago you started because you wanted to feel strong again. Look how far you've come. Keep going!" },
  tr: { item: "Günlük toplam", jeans: "En sevdiğim kot, 30 beden", capsule: "Merhaba! 12 hafta önce kendini yeniden güçlü hissetmek istediğin için başladın. Bak ne kadar yol aldın. Devam et!" },
};

/**
 * @param opts.plateau  Gewicht der letzten 4 Wochen flach setzen (Plateau-Detektiv zeigt Gründe)
 */
export async function seedInsights(admin, { org, clientId, locale = "de", plateau = false }) {
  const tx = TEXT[locale] ?? TEXT.de;
  // Trainingstage aus vorhandenen Einheiten
  const sessions = must(await admin.from("workout_sessions").select("finished_at").eq("client_id", clientId).eq("status", "completed")
    .gte("finished_at", new Date(Date.now() - 60 * 86_400_000).toISOString()), "sessions");
  const trained = new Set(sessions.map((s) => new Date(s.finished_at).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" })));

  // Tagesform: Trainingstage bessere Stimmung, jede dritte Nacht schlecht
  const checks = [];
  for (let i = 1; i <= 56; i++) {
    const d = berlinDay(-i);
    const t = trained.has(d);
    const badNight = i % 3 === 0;
    checks.push({ organization_id: org, client_id: clientId, log_date: d, mood: t ? 4 + (i % 2) : 3, energy: t ? 4 : badNight ? 2 : 3, sleep: badNight ? 2 : 4 + (i % 2) });
  }
  must(await admin.from("daily_checks").upsert(checks, { onConflict: "client_id,log_date" }), "daily_checks");

  // Ernährung: unter der Woche ~1850 kcal, am Wochenende ~2350, nach schlechten Nächten +300; nur Tage ohne eigene Einträge
  await admin.from("nutrition_logs").delete().eq("client_id", clientId).eq("note", MARK);
  const busy = new Set(must(await admin.from("nutrition_logs").select("log_date").eq("client_id", clientId).gte("log_date", berlinDay(-56)), "logs").map((l) => l.log_date));
  const logs = [];
  for (let i = 1; i <= 56; i++) {
    const d = berlinDay(-i);
    if (busy.has(d) || i % 9 === 4) continue; // einzelne Lücken
    const kcal = (isWeekend(d) ? 2350 : 1850) + (i % 3 === 0 ? 300 : 0) + ((i * 37) % 80);
    logs.push({ id: randomUUID(), organization_id: org, client_id: clientId, log_date: d, slot: "other", name: tx.item, amount: 1, unit: "serving",
      kcal, protein_g: Math.round(kcal * 0.045), carbs_g: Math.round(kcal * 0.11), fat_g: Math.round(kcal * 0.035), note: MARK });
  }
  must(await admin.from("nutrition_logs").insert(logs), "nutrition_logs");

  if (plateau) {
    await admin.from("body_measurements").delete().eq("client_id", clientId).eq("metric_key", "weight").gte("measured_on", berlinDay(-27));
    const vals = [66.4, 66.2, 66.5, 66.3, 66.1, 66.4, 66.3, 66.2];
    must(await admin.from("body_measurements").insert(vals.map((v, k) => ({ id: randomUUID(), organization_id: org, client_id: clientId, metric_key: "weight", measured_on: berlinDay(-27 + k * 3 + 3), value: v }))), "weights");
  }

  // Kleidungs-Ziel mit aktuellem Taillenwert
  await admin.from("clothing_goals").delete().eq("client_id", clientId);
  must(await admin.from("clothing_goals").insert({ id: randomUUID(), organization_id: org, client_id: clientId, label: tx.jeans, metric_key: "waist", start_value: 84, target_value: 78,
    fit_log: [{ date: berlinDay(-6), fit: "no" }, { date: berlinDay(-1), fit: "tight" }] }), "clothing_goals");
  await admin.from("body_measurements").delete().eq("client_id", clientId).eq("metric_key", "waist").eq("measured_on", berlinDay(0));
  must(await admin.from("body_measurements").insert({ id: randomUUID(), organization_id: org, client_id: clientId, metric_key: "waist", measured_on: berlinDay(0), value: 80.5 }), "waist");

  // Zeitkapseln: eine fällig (vor 12 Wochen geschrieben), eine noch versiegelt
  await admin.from("time_capsules").delete().eq("client_id", clientId);
  const created = new Date(Date.now() - 84 * 86_400_000);
  must(await admin.from("time_capsules").insert([
    { id: randomUUID(), organization_id: org, client_id: clientId, message: tx.capsule, open_on: berlinDay(0), snapshot: { weight: 71.8 }, created_at: created.toISOString() },
    { id: randomUUID(), organization_id: org, client_id: clientId, message: tx.capsule, open_on: berlinDay(56), snapshot: { weight: 66.3 }, created_at: new Date().toISOString() },
  ]), "time_capsules");
}

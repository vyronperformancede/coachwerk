// Beispieldaten für Wenn-Dann-Pläne und Gewohnheits-Ketten (Hilfe-Screenshots, Funktionsvideos; nur lokal, fiktiv).
import { berlinDay } from "./nutrition-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

// Reihenfolge wie in seed-help.mjs: Wasser, Schritte, Mobility
const TEXT = {
  de: { titles: ["2 Liter Wasser trinken", "Schritte", "10 Minuten Mobility"], unit: "Schritte", cueWater: "ich morgens aufstehe", cueSteps: "ich zu Mittag gegessen habe" },
  en: { titles: ["Drink 2 litres of water", "Steps", "10 minutes of mobility"], unit: "steps", cueWater: "I get up in the morning", cueSteps: "I have had lunch" },
  tr: { titles: ["2 litre su iç", "Adım", "10 dakika mobilite"], unit: "adım", cueWater: "sabah kalktığımda", cueSteps: "öğle yemeğini yediğimde" },
};

/** Titel in der Sprache setzen, Pläne anlegen (Wasser mit Auslöser, Mobility nach Wasser, Schritte mit Auslöser), heutige Einträge leeren. */
export async function seedHabitPlans(admin, { org, clientId, locale = "de" }) {
  const tx = TEXT[locale] ?? TEXT.de;
  const habits = must(await admin.from("habits").select("id, kind").eq("client_id", clientId).is("archived_at", null).order("created_at"), "habits");
  if (habits.length < 3) return;
  const [water, steps, mobility] = habits;
  for (const [h, title] of [[water, tx.titles[0]], [steps, tx.titles[1]], [mobility, tx.titles[2]]]) {
    must(await admin.from("habits").update({ title, ...(h.kind === "count" ? { unit: tx.unit } : {}) }).eq("id", h.id), "habit title");
  }
  await admin.from("habit_plans").delete().eq("client_id", clientId);
  must(await admin.from("habit_plans").insert([
    { habit_id: water.id, organization_id: org, client_id: clientId, cue: tx.cueWater, after_habit_id: null },
    { habit_id: steps.id, organization_id: org, client_id: clientId, cue: tx.cueSteps, after_habit_id: null },
  ]), "plans");
  must(await admin.from("habit_plans").insert({ habit_id: mobility.id, organization_id: org, client_id: clientId, cue: null, after_habit_id: water.id }), "chain");
  await admin.from("habit_logs").delete().eq("client_id", clientId).eq("log_date", berlinDay(0));
}

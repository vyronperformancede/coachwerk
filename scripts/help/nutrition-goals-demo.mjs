// Beispieldaten für Trainings-/Ruhetag-Ziele, adaptives Kalorienziel, Fastentimer und Supplement-Plan
// (Hilfe-Screenshots und Funktionsvideos; nur lokal, fiktiv).
import { randomUUID } from "node:crypto";
import { berlinDay } from "./nutrition-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

/** Montag der zuletzt abgeschlossenen Woche (Berlin). */
function lastWeekStart() {
  const today = berlinDay(0);
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7);
  return d.toISOString().slice(0, 10);
}

const SUPPLEMENTS = {
  de: [["Vitamin D3", "1.000 IE", "morning", []], ["Omega-3", "2 Kapseln", "noon", []], ["Kreatin", "5 g", "post_workout", [0, 2, 4]], ["Magnesium", "300 mg", "bedtime", []]],
  en: [["Vitamin D3", "1,000 IU", "morning", []], ["Omega-3", "2 capsules", "noon", []], ["Creatine", "5 g", "post_workout", [0, 2, 4]], ["Magnesium", "300 mg", "bedtime", []]],
  tr: [["D3 vitamini", "1.000 IU", "morning", []], ["Omega-3", "2 kapsül", "noon", []], ["Kreatin", "5 g", "post_workout", [0, 2, 4]], ["Magnezyum", "300 mg", "bedtime", []]],
};

/**
 * @param admin   Service-Client (umgeht RLS – nur lokal)
 * @param opts.byStaff  Ziele und Supplements „vom Coach“ (Kundenakte), sonst Selbst-Trackerin
 * @param opts.locale   Sprache der Supplement-Namen
 * @param opts.activeFast  laufendes Fasten anlegen (Startzeit vor 13,5 h)
 */
export async function seedNutritionGoals(admin, { org, clientId, userId, byStaff = false, locale = "de", activeFast = true, kcal = 2100, suggested = 1950, status = "pending" }) {
  await admin.from("supplement_items").delete().eq("client_id", clientId);
  await admin.from("fasting_sessions").delete().eq("client_id", clientId);
  await admin.from("nutrition_target_suggestions").delete().eq("client_id", clientId);
  must(await admin.from("client_nutrition_settings").upsert({
    client_id: clientId, organization_id: org,
    kcal_goal: kcal, protein_goal_g: 140, carbs_goal_g: 230, fat_goal_g: 65,
    rest_kcal_goal: kcal - 300, rest_protein_goal_g: 140, rest_carbs_goal_g: 155, rest_fat_goal_g: 65,
    training_weekdays: [0, 2, 4], adaptive_enabled: true, weekly_rate_kg: -0.25, goals_set_by_staff: byStaff,
  }), "Tagesziele");

  must(await admin.from("nutrition_target_suggestions").insert({
    organization_id: org, client_id: clientId, week_start: lastWeekStart(), status, logged_days: 12, weigh_ins: 5,
    avg_intake_kcal: kcal - 40, weight_trend_kg_week: 0.1, estimated_tdee_kcal: kcal - 130, weekly_rate_kg: -0.25, current_kcal: kcal, suggested_kcal: suggested,
  }), "Vorschlag");

  const fasts = [];
  for (const [ago, hours, target] of [[6, 16.4, 16], [5, 15.2, 16], [4, 16.8, 16], [3, 17.1, 16], [2, 16.2, 16], [1, 16.5, 16]]) {
    const start = new Date(Date.now() - ago * 86_400_000 - 2 * 3_600_000);
    fasts.push({ id: randomUUID(), organization_id: org, client_id: clientId, started_at: start.toISOString(), ended_at: new Date(start.getTime() + hours * 3_600_000).toISOString(), target_hours: target });
  }
  if (activeFast) fasts.push({ id: randomUUID(), organization_id: org, client_id: clientId, started_at: new Date(Date.now() - 13.5 * 3_600_000).toISOString(), ended_at: null, target_hours: 16 });
  must(await admin.from("fasting_sessions").insert(fasts), "Fasten");

  const items = SUPPLEMENTS[locale] ?? SUPPLEMENTS.de;
  const rows = items.map(([name, dose, timing, weekdays], i) => ({ id: randomUUID(), organization_id: org, client_id: clientId, name, dose, timing, weekdays, sort_order: i, by_staff: byStaff, created_by: userId, created_at: new Date(Date.now() - 20 * 86_400_000).toISOString() }));
  must(await admin.from("supplement_items").insert(rows), "Supplements");
  const intakes = [];
  for (let i = 1; i <= 6; i++) for (const [k, r] of rows.entries()) if ((i + k) % 5 !== 0) intakes.push({ item_id: r.id, organization_id: org, client_id: clientId, intake_date: berlinDay(-i) });
  intakes.push({ item_id: rows[0].id, organization_id: org, client_id: clientId, intake_date: berlinDay(0) });
  must(await admin.from("supplement_intakes").insert(intakes), "Einnahmen");
  return { supplements: rows.map((r) => r.id) };
}

/** Supplement-Namen und Mengen der Beispieldaten in die Aufnahmesprache umstellen (alle lokalen Demo-Konten). */
export async function localizeSupplements(admin, locale) {
  const target = SUPPLEMENTS[locale] ?? SUPPLEMENTS.de;
  for (const [i, [name, dose]] of target.entries()) {
    const names = Object.values(SUPPLEMENTS).map((l) => l[i][0]);
    await admin.from("supplement_items").update({ name, dose }).in("name", names);
  }
}

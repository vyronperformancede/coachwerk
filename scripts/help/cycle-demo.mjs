// Beispieldaten fürs zyklusbasierte Training (Hilfe-Screenshots, Funktionsvideos): Zyklus-Tracker mit Anpassung für
// Jana (Selbst-Trackerin) und Lena (betreute Kundin, Freigabe an ihren Coach). Schaltet lokal den globalen Schalter
// module.cycle_tracking ein. Nur lokal, fiktive Daten.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const iso = (d) => d.toISOString().slice(0, 10);
const shift = (days) => { const d = new Date(); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(d.getUTCDate() + days); return iso(d); };

/**
 * Drei Perioden im 28-Tage-Rhythmus, heute ist Zyklustag `day` (Standard 25 = späte Lutealphase:
 * Vorschlag „leichter“ und Kalorienzuschlag sichtbar). Ersetzt vorhandene Zyklusdaten der Person.
 */
export async function seedCycle(admin, { org, clientId, shareWithMember = null, day = 25 }) {
  if (!/^(http:\/\/(127\.0\.0\.1|localhost))/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) throw new Error("Nur lokal.");
  must(await admin.from("feature_flags").update({ enabled: true }).eq("key", "module.cycle_tracking"), "flag");
  await admin.from("cycle_entries").delete().eq("client_id", clientId);
  await admin.from("health_shares").delete().eq("client_id", clientId).eq("module", "cycle");
  await admin.from("cycle_settings").delete().eq("client_id", clientId);
  const lastStart = shift(-(day - 1));
  must(await admin.from("cycle_settings").insert({
    client_id: clientId, organization_id: org, cycle_type: "natural", avg_cycle_length: 28, period_length: 5,
    adapt_training: true, adapt_nutrition: true, luteal_kcal: 150, sync_consent_at: new Date(Date.now() - 20 * 86_400_000).toISOString(),
  }), "settings");
  const flows = ["medium", "heavy", "medium", "light"];
  const rows = [];
  for (const back of [0, 28, 56]) {
    flows.forEach((flow, i) => rows.push({
      id: randomUUID(), organization_id: org, client_id: clientId, entry_date: shift(-(day - 1) - back + i), flow,
      wellbeing: i === 1 ? 2 : 3, symptoms: i < 2 ? ["Krämpfe"] : [],
    }));
  }
  // Ein paar Tage mit guter Tagesform in der Follikelphase
  for (const d of [8, 10, 12]) rows.push({ id: randomUUID(), organization_id: org, client_id: clientId, entry_date: shift(-(day - 1) - 28 + d - 1), flow: "none", wellbeing: 5, symptoms: [] });
  must(await admin.from("cycle_entries").insert(rows.filter((r) => r.entry_date <= shift(0))), "entries");
  if (shareWithMember) must(await admin.from("health_shares").insert({ organization_id: org, client_id: clientId, member_id: shareWithMember, module: "cycle" }), "share");
  return lastStart;
}

/** Symptom-Namen auf die Aufnahmesprache umstellen. */
export async function localizeCycle(admin, locale) {
  const word = { de: "Krämpfe", en: "Cramps", tr: "Kramplar" }[locale] ?? "Krämpfe";
  const rows = (await admin.from("cycle_entries").select("id, symptoms").neq("symptoms", "{}")).data ?? [];
  for (const r of rows) await admin.from("cycle_entries").update({ symptoms: [word] }).eq("id", r.id);
}

const PLAN = { de: "Ganzkörper (Demo)", en: "Full body (demo)", tr: "Tüm vücut (demo)" };

/**
 * Kleiner eigener Plan (jeder Wochentag ein Ganzkörper-Tag mit Gewichten), damit im Training „Leichter starten“
 * zu sehen ist. Legt ihn nur einmal an; Name je Sprache.
 */
export async function seedCyclePlan(admin, { org, clientId, userId, locale = "de" }) {
  const existing = (await admin.from("workout_programs").select("id").eq("organization_id", org).eq("description", "demo:cycle").maybeSingle()).data;
  if (existing) { await admin.from("workout_programs").update({ name: PLAN[locale] ?? PLAN.de }).eq("id", existing.id); return existing.id; }
  const rows = must(await admin.from("exercises").select("id, slug").is("organization_id", null).in("slug", ["back-squat", "bench-press", "seated-cable-row", "hip-thrust"]), "exercises");
  const ex = Object.fromEntries(rows.map((r) => [r.slug, r.id]));
  const program = randomUUID(), version = randomUUID(), week = randomUUID();
  must(await admin.from("workout_programs").insert({ id: program, organization_id: org, name: PLAN[locale] ?? PLAN.de, description: "demo:cycle", created_by: userId }), "program");
  must(await admin.from("workout_program_versions").insert({ id: version, program_id: program, organization_id: org, version: 1, status: "draft", created_by: userId }), "version");
  must(await admin.from("workout_weeks").insert({ id: week, version_id: version, organization_id: org, week_index: 0, label: "1" }), "week");
  for (let idx = 0; idx < 7; idx += 1) {
    const day = randomUUID();
    must(await admin.from("workout_days").insert({ id: day, week_id: week, organization_id: org, day_index: idx }), "day");
    const list = [["back-squat", 60], ["bench-press", 45], ["seated-cable-row", 40], ["hip-thrust", 80]].filter(([s]) => ex[s]);
    for (const [i, [slug, kg]] of list.entries()) {
      must(await admin.from("workout_exercises").insert({ id: randomUUID(), day_id: day, organization_id: org, exercise_id: ex[slug], sort_order: i, sets: 3, reps_min: 8, reps_max: 10, weight_kg: kg, rest_seconds: 90 }), "exercise");
    }
  }
  const start = shift(-14);
  must(await admin.from("workout_program_versions").update({ status: "published", published_at: new Date(Date.now() - 14 * 86_400_000).toISOString(), effective_from: start }).eq("id", version), "publish");
  await admin.from("program_assignments").delete().eq("client_id", clientId);
  must(await admin.from("program_assignments").insert({ id: randomUUID(), organization_id: org, program_id: program, client_id: clientId, start_date: start, repeat: true, assigned_by: userId }), "assignment");
  return program;
}

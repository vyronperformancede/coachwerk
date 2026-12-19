import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Trainings-/Ruhetag-Ziele, adaptives Kalorienziel, Fastentimer und Supplement-Plan (Migration 20261213004000). */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, assistantA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string;
let flagBefore = false;
let self: { id: string; client: SupabaseClient; org: string; clientId: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Montag der zuletzt abgeschlossenen Woche (wie private.last_full_week_start, Berlin ≈ UTC für Datumsgrenzen hier ausreichend) */
async function lastWeekStart() {
  const now = new Date();
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7) - 7));
  return iso(monday);
}

/** 14 Tage Zufuhr und 21 Tage Gewicht bis zum Sonntag der Auswertungswoche anlegen. */
async function seedHistory(org: string, client: string, weekStart: string, kcal: number, kgStart: number, kgPerWeek: number) {
  const end = new Date(`${weekStart}T12:00:00Z`); end.setUTCDate(end.getUTCDate() + 6);
  const logs = []; const weights = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(end); d.setUTCDate(d.getUTCDate() - i);
    logs.push({ id: randomUUID(), organization_id: org, client_id: client, log_date: iso(d), slot: "lunch", name: "Essen", amount: 1, unit: "g", kcal, protein_g: 150, carbs_g: 200, fat_g: 70 });
  }
  for (let i = 0; i < 21; i += 3) {
    const d = new Date(end); d.setUTCDate(d.getUTCDate() - i);
    weights.push({ id: randomUUID(), organization_id: org, client_id: client, metric_key: "weight", measured_on: iso(d), value: kgStart + ((21 - i) / 7) * kgPerWeek });
  }
  expect((await admin().from("nutrition_logs").insert(logs)).error).toBeNull();
  expect((await admin().from("body_measurements").insert(weights)).error).toBeNull();
}

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, assistantA] = await Promise.all(["ng-ownerA", "ng-ownerB", "ng-clientA", "ng-clientA2", "ng-coachA", "ng-asstA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Ziele A", p_slug: slug("ng-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Ziele B", p_slug: slug("ng-b") });
  for (const [u, key] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: key, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (key === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  for (const [u, role] of [[coachA, "coach"], [assistantA, "assistant_coach"]] as const) {
    const m = await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role }).select("id").single();
    await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: m.data!.id });
  }
  // Selbst-Tracker mit persönlichem Bereich (Registrierungsschalter kurz einschalten, danach zurücksetzen)
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  await admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled: true });
  const email = `ng-self-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Selbst Muster", account_type: "self" } });
  const c = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  await c.auth.signInWithPassword({ email, password });
  const { data: org } = await c.rpc("create_personal_workspace");
  const cid = (await admin().from("clients").select("id").eq("organization_id", org as string).single()).data!.id as string;
  self = { id: data.user!.id, client: c, org: org as string, clientId: cid };
});
afterAll(async () => {
  await admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled: flagBefore });
});

describe("Tagesziele", () => {
  it("Kunde setzt eigene Trainings-/Ruhetag-Ziele; Kennzeichen 'vom Team' kann er nicht setzen", async () => {
    const r = await clientA.client.from("client_nutrition_settings").upsert({
      client_id: clientRowA, organization_id: orgA, kcal_goal: 2600, rest_kcal_goal: 2200, training_weekdays: [0, 2, 4], goals_set_by_staff: true,
    });
    expect(r.error).toBeNull();
    const row = (await clientA.client.from("client_nutrition_settings").select("rest_kcal_goal, training_weekdays, goals_set_by_staff").eq("client_id", clientRowA).single()).data;
    expect(row).toEqual({ rest_kcal_goal: 2200, training_weekdays: [0, 2, 4], goals_set_by_staff: false });
    expect((await clientA.client.from("client_nutrition_settings").update({ training_weekdays: [7] }).eq("client_id", clientRowA)).error).not.toBeNull();
  });

  it("Wochenkonto: Kalorien je Tag als Abweichung, Minus erlaubt, NULL = automatisch, Grenze ±1500", async () => {
    const boost = [null, null, null, null, null, 650, -200];
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_boost: boost as number[] }).eq("client_id", clientRowA)).error).toBeNull();
    expect((await clientA.client.from("client_nutrition_settings").select("bank_boost").eq("client_id", clientRowA).single()).data?.bank_boost).toEqual(boost);
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_boost: [0, 0, 0, 0, 0, 0, -1600] }).eq("client_id", clientRowA)).error).not.toBeNull();
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_boost: [0, 0, 0] }).eq("client_id", clientRowA)).error).not.toBeNull();
    // Andere Kunden ändern fremde Einstellungen nicht
    await clientA2.client.from("client_nutrition_settings").update({ bank_boost: [1, 1, 1, 1, 1, 1, 1] }).eq("client_id", clientRowA);
    expect((await clientA.client.from("client_nutrition_settings").select("bank_boost").eq("client_id", clientRowA).single()).data?.bank_boost).toEqual(boost);
  });
  it("Coach mit Ernährungsrecht setzt Ziele per RPC; Assistenz und Fremde nicht", async () => {
    const goals = { kcal_goal: 2500, protein_goal_g: 170, carbs_goal_g: 280, fat_goal_g: 70, rest_kcal_goal: 2100, rest_carbs_goal_g: 180, training_weekdays: [1, 3], adaptive_enabled: true, weekly_rate_kg: -0.5 };
    expect((await coachA.client.rpc("set_client_nutrition_goals", { p_client: clientRowA, p_goals: goals })).error).toBeNull();
    expect((await assistantA.client.rpc("set_client_nutrition_goals", { p_client: clientRowA, p_goals: goals })).error).not.toBeNull();
    expect((await ownerB.client.rpc("set_client_nutrition_goals", { p_client: clientRowA, p_goals: goals })).error).not.toBeNull();
    expect((await clientA.client.rpc("set_client_nutrition_goals", { p_client: clientRowA, p_goals: goals })).error).not.toBeNull();
    const row = (await clientA.client.from("client_nutrition_settings").select("kcal_goal, training_weekdays, adaptive_enabled, weekly_rate_kg, goals_set_by_staff").eq("client_id", clientRowA).single()).data;
    expect(row).toEqual({ kcal_goal: 2500, training_weekdays: [1, 3], adaptive_enabled: true, weekly_rate_kg: -0.5, goals_set_by_staff: true });
    // Kunde ändert nur die Anzeige-Einstellung: Kennzeichen bleibt
    await clientA.client.from("client_nutrition_settings").update({ hide_calories: true }).eq("client_id", clientRowA);
    expect((await clientA.client.from("client_nutrition_settings").select("goals_set_by_staff").eq("client_id", clientRowA).single()).data?.goals_set_by_staff).toBe(true);
    await clientA.client.from("client_nutrition_settings").update({ hide_calories: false }).eq("client_id", clientRowA);
  });
});

describe("Wochenkonto-Untergrenze", () => {
  const minOf = async () => (await clientA.client.from("client_nutrition_settings").select("bank_min_unit, bank_min_value, bank_min_by_staff").eq("client_id", clientRowA).single()).data;
  it("Kunde stellt selbst ein (Prozent oder kcal, im Bereich), Kennzeichen 'vom Team' kann er nicht setzen", async () => {
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_min_unit: "pct", bank_min_value: 50, bank_min_by_staff: true }).eq("client_id", clientRowA)).error).toBeNull();
    expect(await minOf()).toEqual({ bank_min_unit: "pct", bank_min_value: 50, bank_min_by_staff: false });
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_min_value: 20 }).eq("client_id", clientRowA)).error).not.toBeNull();
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_min_unit: "kcal", bank_min_value: 50 }).eq("client_id", clientRowA)).error).not.toBeNull();
  });
  it("Coach legt fest und sperrt; Kunde kann nicht mehr ändern; nach Freigabe wieder", async () => {
    expect((await assistantA.client.rpc("set_client_bank_min", { p_client: clientRowA, p_unit: "kcal", p_value: 1400, p_lock: true })).error).not.toBeNull();
    expect((await ownerB.client.rpc("set_client_bank_min", { p_client: clientRowA, p_unit: "kcal", p_value: 1400, p_lock: true })).error).not.toBeNull();
    expect((await clientA.client.rpc("set_client_bank_min", { p_client: clientRowA, p_unit: "kcal", p_value: 1400, p_lock: false })).error).not.toBeNull();
    expect((await coachA.client.rpc("set_client_bank_min", { p_client: clientRowA, p_unit: "kcal", p_value: 1400, p_lock: true })).error).toBeNull();
    expect(await minOf()).toEqual({ bank_min_unit: "kcal", bank_min_value: 1400, bank_min_by_staff: true });
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_min_value: 1000 }).eq("client_id", clientRowA)).error).not.toBeNull();
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_min_by_staff: false }).eq("client_id", clientRowA)).error).toBeNull();
    expect((await minOf())?.bank_min_by_staff).toBe(true);
    // Andere Einstellungen bleiben für den Kunden änderbar
    expect((await clientA.client.from("client_nutrition_settings").update({ week_start: 5 }).eq("client_id", clientRowA)).error).toBeNull();
    expect((await coachA.client.rpc("set_client_bank_min", { p_client: clientRowA, p_unit: "kcal", p_value: 1400, p_lock: false })).error).toBeNull();
    expect((await clientA.client.from("client_nutrition_settings").update({ bank_min_value: 1000 }).eq("client_id", clientRowA)).error).toBeNull();
    expect(await minOf()).toEqual({ bank_min_unit: "kcal", bank_min_value: 1000, bank_min_by_staff: false });
  });
});

describe("Adaptives Kalorienziel", () => {
  let suggestionId: string;
  it("Wochenvorschlag aus Zufuhr und Gewichtstrend, begrenzt auf ±250 kcal", async () => {
    const ws = await lastWeekStart();
    // 2500 kcal gegessen, Gewicht stabil → Verbrauch ≈ 2500; Ziel −0,5 kg/Woche → 2500 − 550 = 1950 → begrenzt auf 2250
    await seedHistory(orgA, clientRowA, ws, 2500, 80, 0);
    expect((await admin().rpc("generate_nutrition_target_suggestions", { p_limit: 500 })).error).toBeNull();
    const s = (await clientA.client.from("nutrition_target_suggestions").select("*").eq("client_id", clientRowA).single()).data!;
    expect(s.status).toBe("pending");
    expect(s.week_start).toBe(ws);
    expect(s.current_kcal).toBe(2500);
    expect(s.suggested_kcal).toBe(2250);
    expect(s.estimated_tdee_kcal).toBe(2500);
    expect(s.logged_days).toBe(14);
    suggestionId = s.id;
    // Andere Kunden sehen nichts; Coach wird ohne Zahlen benachrichtigt
    expect((await clientA2.client.from("nutrition_target_suggestions").select("id").eq("id", suggestionId)).data).toEqual([]);
    expect((await ownerB.client.from("nutrition_target_suggestions").select("id").eq("id", suggestionId)).data).toEqual([]);
    const n = (await coachA.client.from("notifications").select("params, link").eq("type_key", "coach.nutrition_target")).data;
    expect(n).toHaveLength(1);
    expect(n?.[0]?.params).toEqual({});
    // Direktes Schreiben ist für niemanden erlaubt
    expect((await clientA.client.from("nutrition_target_suggestions").update({ status: "accepted" }).eq("id", suggestionId).select("id")).data ?? []).toEqual([]);
  });

  it("Coach-Kunde kann nicht selbst bestätigen; Assistenz ohne Recht auch nicht", async () => {
    expect((await clientA.client.rpc("decide_nutrition_target_suggestion", { p_id: suggestionId, p_accept: true })).error).not.toBeNull();
    expect((await assistantA.client.rpc("decide_nutrition_target_suggestion", { p_id: suggestionId, p_accept: true })).error).not.toBeNull();
  });

  it("Coach bestätigt: Trainings- und Ruhetag verschieben sich um dieselbe Differenz, Kohlenhydrate gleichen aus", async () => {
    expect((await coachA.client.rpc("decide_nutrition_target_suggestion", { p_id: suggestionId, p_accept: true, p_kcal: 2300 })).error).toBeNull();
    const row = (await clientA.client.from("client_nutrition_settings").select("kcal_goal, carbs_goal_g, protein_goal_g, rest_kcal_goal, rest_carbs_goal_g, goals_set_by_staff").eq("client_id", clientRowA).single()).data;
    expect(row).toEqual({ kcal_goal: 2300, carbs_goal_g: 230, protein_goal_g: 170, rest_kcal_goal: 1900, rest_carbs_goal_g: 130, goals_set_by_staff: true });
    const s = (await clientA.client.from("nutrition_target_suggestions").select("status, applied_kcal").eq("id", suggestionId).single()).data;
    expect(s).toEqual({ status: "accepted", applied_kcal: 2300 });
    expect((await clientA.client.from("notifications").select("type_key").eq("type_key", "client.nutrition_target")).data).toHaveLength(1);
    expect((await coachA.client.rpc("decide_nutrition_target_suggestion", { p_id: suggestionId, p_accept: false })).error?.message).toContain("already_decided");
  });

  it("Selbst-Tracker: zu wenig Daten, dann eigener Vorschlag selbst bestätigt", async () => {
    await self.client.from("client_nutrition_settings").upsert({ client_id: self.clientId, organization_id: self.org, kcal_goal: 2000, adaptive_enabled: true, weekly_rate_kg: 0 });
    const r1 = await self.client.rpc("refresh_nutrition_target_suggestion", { p_client: self.clientId });
    expect(r1.error).toBeNull();
    let s = (await self.client.from("nutrition_target_suggestions").select("id, status, reason").eq("client_id", self.clientId).single()).data!;
    expect(s).toMatchObject({ status: "insufficient", reason: "few_logs" });
    // 2000 kcal gegessen, 0,5 kg/Woche abgenommen → Verbrauch ≈ 2550, Ziel halten → +250 (Grenze) = 2250
    const ws = await lastWeekStart();
    await seedHistory(self.org, self.clientId, ws, 2000, 80, -0.5);
    await self.client.rpc("refresh_nutrition_target_suggestion", { p_client: self.clientId });
    s = (await self.client.from("nutrition_target_suggestions").select("id, status, reason, suggested_kcal").eq("client_id", self.clientId).single()).data!;
    expect(s).toMatchObject({ status: "pending", reason: null, suggested_kcal: 2250 });
    expect((await clientA.client.rpc("refresh_nutrition_target_suggestion", { p_client: self.clientId })).error).not.toBeNull();
    expect((await self.client.rpc("decide_nutrition_target_suggestion", { p_id: s.id, p_accept: true, p_kcal: 900 })).error?.message).toContain("invalid_kcal");
    expect((await self.client.rpc("decide_nutrition_target_suggestion", { p_id: s.id, p_accept: true })).error).toBeNull();
    expect((await self.client.from("client_nutrition_settings").select("kcal_goal").eq("client_id", self.clientId).single()).data?.kcal_goal).toBe(2250);
  });
});

describe("Fastentimer", () => {
  let fastId: string;
  it("Kunde startet ein Fasten; ein zweites gleichzeitig ist nicht möglich", async () => {
    fastId = randomUUID();
    const started = new Date(Date.now() - 2 * 3_600_000).toISOString();
    expect((await clientA.client.from("fasting_sessions").insert({ id: fastId, organization_id: orgA, client_id: clientRowA, started_at: started, target_hours: 16 })).error).toBeNull();
    expect((await clientA.client.from("fasting_sessions").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, started_at: started, target_hours: 16 })).error?.code).toBe("23505");
    // Start in der Zukunft, fremder Kunde, Coach: abgelehnt
    expect((await clientA2.client.from("fasting_sessions").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA2, started_at: new Date(Date.now() + 3_600_000).toISOString(), target_hours: 16 })).error).not.toBeNull();
    expect((await clientA2.client.from("fasting_sessions").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, started_at: started, target_hours: 16 })).error).not.toBeNull();
    expect((await coachA.client.from("fasting_sessions").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, started_at: started, target_hours: 16 })).error).not.toBeNull();
  });
  it("Team sieht das Fasten, kann es aber nicht ändern; Kunde beendet es", async () => {
    for (const u of [coachA, assistantA]) expect((await u.client.from("fasting_sessions").select("id").eq("id", fastId)).data).toHaveLength(1);
    expect((await clientA2.client.from("fasting_sessions").select("id").eq("id", fastId)).data).toEqual([]);
    expect((await coachA.client.from("fasting_sessions").update({ ended_at: new Date().toISOString() }).eq("id", fastId).select("id")).data ?? []).toEqual([]);
    expect((await clientA.client.from("fasting_sessions").update({ ended_at: new Date().toISOString() }).eq("id", fastId)).error).toBeNull();
    expect((await clientA.client.from("fasting_sessions").update({ client_id: clientRowA2 }).eq("id", fastId)).error).not.toBeNull();
  });
});

describe("Supplement-Plan", () => {
  let coachItem: string, ownItem: string;
  it("Coach legt Einträge an (gesperrt für den Kunden), Kunde eigene", async () => {
    coachItem = randomUUID(); ownItem = randomUUID();
    expect((await coachA.client.from("supplement_items").insert({ id: coachItem, organization_id: orgA, client_id: clientRowA, name: "Kreatin", dose: "5 g", timing: "morning" })).error).toBeNull();
    expect((await assistantA.client.from("supplement_items").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, name: "X" })).error).not.toBeNull();
    expect((await clientA.client.from("supplement_items").insert({ id: ownItem, organization_id: orgA, client_id: clientRowA, name: "Vitamin D", timing: "noon", weekdays: [0, 3], by_staff: true })).error).toBeNull();
    const rows = (await clientA.client.from("supplement_items").select("id, by_staff").eq("client_id", clientRowA).order("name")).data;
    expect(rows).toEqual([{ id: coachItem, by_staff: true }, { id: ownItem, by_staff: false }]);
    // Kunde kann Coach-Eintrag weder ändern noch löschen
    expect((await clientA.client.from("supplement_items").update({ name: "Anders" }).eq("id", coachItem).select("id")).data ?? []).toEqual([]);
    expect((await clientA.client.from("supplement_items").delete().eq("id", coachItem).select("id")).data ?? []).toEqual([]);
    expect((await clientA.client.from("supplement_items").update({ dose: "1000 IE" }).eq("id", ownItem)).error).toBeNull();
    expect((await clientA2.client.from("supplement_items").select("id").eq("client_id", clientRowA)).data).toEqual([]);
  });
  it("Kunde hakt ab; Team sieht die Einnahme, darf aber nicht abhaken", async () => {
    const today = new Date().toISOString().slice(0, 10);
    expect((await clientA.client.from("supplement_intakes").insert({ item_id: coachItem, organization_id: orgA, client_id: clientRowA, intake_date: today })).error).toBeNull();
    expect((await coachA.client.from("supplement_intakes").select("item_id").eq("client_id", clientRowA)).data).toHaveLength(1);
    expect((await coachA.client.from("supplement_intakes").insert({ item_id: ownItem, organization_id: orgA, client_id: clientRowA, intake_date: today })).error).not.toBeNull();
    // Fremdes Supplement einem anderen Kunden zuordnen: abgelehnt
    expect((await clientA2.client.from("supplement_intakes").insert({ item_id: coachItem, organization_id: orgA, client_id: clientRowA2, intake_date: today })).error).not.toBeNull();
    expect((await clientA.client.from("supplement_intakes").delete().eq("item_id", coachItem).eq("intake_date", today)).error).toBeNull();
  });
});

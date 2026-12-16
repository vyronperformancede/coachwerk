import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 8: Laborwerte und Zyklus-Tracker – standardmäßig aus, nur Kunde und ausdrücklich freigegebene Teammitglieder. */
let owner: TestUser, coach: TestUser, other: TestUser, c1: TestUser, c2: TestUser;
let org: string, cl1: string, cl2: string, coachMember: string;
const flags = async (on: boolean) => {
  await admin().from("feature_flags").update({ enabled: on }).in("key", ["module.lab_values", "module.cycle_tracking"]);
};

beforeAll(async () => {
  [owner, coach, other, c1, c2] = await Promise.all(["p8-owner", "p8-coach", "p8-other", "p8-c1", "p8-c2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P8", p_slug: slug("p8") })).data as string;
  [cl1, cl2] = [randomUUID(), randomUUID()];
  await admin().from("clients").insert([
    { id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" },
    { id: cl2, organization_id: org, first_name: "Zwei", user_id: c2.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([c1, c2].map((c) => ({ organization_id: org, user_id: c.id, role: "client" })));
  coachMember = (await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single()).data!.id;
  await admin().from("organization_members").insert({ organization_id: org, user_id: other.id, role: "coach" });
  // Coach ist dem Kunden zugewiesen – sieht Gesundheitsdaten trotzdem nur mit Freigabe
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: cl1, member_id: coachMember, is_primary: true });
});
afterAll(async () => { await flags(false); });

describe("Laborwerte", () => {
  it("ohne globalen Schalter und Freischaltung ist das Modul aus", async () => {
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["lab_values", "cycle_tracking"] });
    await flags(false);
    expect((await c1.client.from("lab_results").insert({ organization_id: org, client_id: cl1, measured_on: "2026-12-01", marker: "Ferritin", value: 40 })).error).not.toBeNull();
    await flags(true);
    expect((await c1.client.from("lab_results").insert({ organization_id: org, client_id: cl1, measured_on: "2026-12-01", marker: "Ferritin", value: 40, unit: "ng/ml", ref_low: 30, ref_high: 400 })).error).toBeNull();
  });

  it("nur der Kunde selbst; Coach erst nach Freigabe, Widerruf wirkt sofort", async () => {
    expect((await c2.client.from("lab_results").select("id")).data).toEqual([]);
    expect((await coach.client.from("lab_results").select("id")).data).toEqual([]);
    expect((await coach.client.from("lab_results").insert({ organization_id: org, client_id: cl1, measured_on: "2026-12-01", marker: "x", value: 1 })).error).not.toBeNull();
    // Coach kann sich keine Freigabe selbst erteilen
    expect((await coach.client.from("health_shares").insert({ organization_id: org, client_id: cl1, member_id: coachMember, module: "lab" })).error).not.toBeNull();
    const share = await c1.client.from("health_shares").insert({ organization_id: org, client_id: cl1, member_id: coachMember, module: "lab" }).select("id").single();
    expect(share.error).toBeNull();
    expect((await coach.client.from("lab_results").select("marker")).data).toEqual([{ marker: "Ferritin" }]);
    expect((await other.client.from("lab_results").select("id")).data).toEqual([]);
    // Freigabe für Laborwerte gilt nicht für Zyklusdaten
    expect((await coach.client.from("cycle_entries").select("id")).data).toEqual([]);
    // Lesen ja, ändern nein
    await coach.client.from("lab_results").update({ value: 999 }).eq("client_id", cl1);
    expect((await admin().from("lab_results").select("value").eq("client_id", cl1).single()).data!.value).toBe(40);
    await c1.client.from("health_shares").delete().eq("id", share.data!.id);
    expect((await coach.client.from("lab_results").select("id")).data).toEqual([]);
  });

  it("globaler Schalter aus: auch bestehende Freigaben greifen nicht", async () => {
    await c1.client.from("health_shares").insert({ organization_id: org, client_id: cl1, member_id: coachMember, module: "lab" });
    await flags(false);
    expect((await coach.client.from("lab_results").select("id")).data).toEqual([]);
    expect((await c1.client.from("lab_results").select("id")).data).toEqual([]);
    await flags(true);
  });
});

describe("Zyklus-Tracker", () => {
  it("erst nach eigener Aktivierung, nie automatisch für Coaches, vollständig löschbar", async () => {
    expect((await c1.client.from("cycle_entries").insert({ organization_id: org, client_id: cl1, entry_date: "2026-12-05", flow: "light" })).error?.message).toContain("cycle_not_enabled");
    expect((await c1.client.from("cycle_settings").insert({ client_id: cl1, organization_id: org })).error).toBeNull();
    expect((await c1.client.from("cycle_entries").insert({ organization_id: org, client_id: cl1, entry_date: "2026-12-05", flow: "light", symptoms: ["Krämpfe"], wellbeing: 3 })).error).toBeNull();
    expect((await coach.client.from("cycle_entries").select("id")).data).toEqual([]);
    expect((await c2.client.from("cycle_entries").select("id")).data).toEqual([]);
    await c1.client.from("health_shares").insert({ organization_id: org, client_id: cl1, member_id: coachMember, module: "cycle" });
    expect((await coach.client.from("cycle_entries").select("flow")).data).toEqual([{ flow: "light" }]);
    expect((await c1.client.rpc("delete_cycle_data")).data).toBe(1);
    expect((await admin().from("cycle_entries").select("id").eq("client_id", cl1)).data).toEqual([]);
    expect((await admin().from("cycle_settings").select("client_id").eq("client_id", cl1)).data).toEqual([]);
    expect((await admin().from("health_shares").select("id").eq("client_id", cl1).eq("module", "cycle")).data).toEqual([]);
  });
});

describe("Zyklusbasiertes Training", () => {
  it("Anpassung nur mit Einwilligung; Coach liest Einstellungen nur mit Freigabe, ändern nie", async () => {
    await flags(true);
    expect((await c1.client.from("cycle_settings").insert({ client_id: cl1, organization_id: org })).error).toBeNull();
    // Anpassung ohne Einwilligung scheitert an der Prüfregel
    expect((await c1.client.from("cycle_settings").update({ adapt_training: true }).eq("client_id", cl1)).error?.message).toContain("cycle_settings_sync_consent");
    expect((await c1.client.from("cycle_settings").update({
      adapt_training: true, adapt_nutrition: true, luteal_kcal: 200, cycle_type: "natural", avg_cycle_length: 30, last_period_start: "2026-12-01",
      sync_consent_at: new Date().toISOString(),
    }).eq("client_id", cl1)).error).toBeNull();
    // Ungültige Werte
    expect((await c1.client.from("cycle_settings").update({ luteal_kcal: 900 }).eq("client_id", cl1)).error).not.toBeNull();
    expect((await c1.client.from("cycle_settings").update({ cycle_type: "x" }).eq("client_id", cl1)).error).not.toBeNull();
    // Ohne Freigabe sieht weder Coach noch andere Kundin etwas
    expect((await coach.client.from("cycle_settings").select("client_id")).data).toEqual([]);
    expect((await c2.client.from("cycle_settings").select("client_id")).data).toEqual([]);
    await c1.client.from("health_shares").insert({ organization_id: org, client_id: cl1, member_id: coachMember, module: "cycle" });
    expect((await coach.client.from("cycle_settings").select("adapt_training, luteal_kcal")).data).toEqual([{ adapt_training: true, luteal_kcal: 200 }]);
    expect((await other.client.from("cycle_settings").select("client_id")).data).toEqual([]);
    // Coach kann nichts ändern (Update trifft keine Zeile)
    await coach.client.from("cycle_settings").update({ luteal_kcal: 0 }).eq("client_id", cl1);
    expect((await admin().from("cycle_settings").select("luteal_kcal").eq("client_id", cl1).single()).data?.luteal_kcal).toBe(200);
    // Globaler Schalter aus: auch mit Freigabe nichts sichtbar; öffentliche Abfrage zeigt den Schalter
    await flags(false);
    expect((await coach.client.from("cycle_settings").select("client_id")).data).toEqual([]);
    expect((await owner.client.rpc("cycle_module_enabled")).data).toBe(false);
    await flags(true);
    expect((await owner.client.rpc("cycle_module_enabled")).data).toBe(true);
    // Vollständige Löschung entfernt auch die Einstellungen
    await c1.client.rpc("delete_cycle_data");
    expect((await admin().from("cycle_settings").select("client_id").eq("client_id", cl1)).data).toEqual([]);
  });
});

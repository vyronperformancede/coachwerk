import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Laborbefund per KI auslesen: Schalter + Laborwerte-Modul + kein Testzeitraum; Aktivierung je Organisation; eigene Einwilligung. */
let owner: TestUser, coach: TestUser, c1: TestUser, c2: TestUser;
let org: string;
const flags = async (lab: boolean, labAi: boolean) => {
  await admin().from("feature_flags").update({ enabled: lab }).eq("key", "module.lab_values");
  await admin().from("feature_flags").update({ enabled: labAi }).eq("key", "module.lab_ai");
};
const features = async (u: TestUser) => ((await u.client.rpc("my_entitlements", { p_org: org })).data as { features: string[] }).features;

beforeAll(async () => {
  [owner, coach, c1, c2] = await Promise.all(["labai-owner", "labai-coach", "labai-c1", "labai-c2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "LabAI", p_slug: slug("labai") })).data as string;
  for (const [u, n] of [[c1, "Eins"], [c2, "Zwei"]] as const) {
    await admin().from("clients").insert({ id: randomUUID(), organization_id: org, first_name: n, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
  }
  await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" });
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["lab_values", "lab_ai"] });
  await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
});
afterAll(async () => { await flags(false, false); });

describe("Freischaltung", () => {
  it("nur mit beiden Schaltern, Laborwerte-Modul und außerhalb des Testzeitraums", async () => {
    await flags(false, false);
    expect(await features(owner)).not.toContain("lab_ai");
    await flags(false, true);
    expect(await features(owner)).not.toContain("lab_ai"); // Laborwerte-Modul selbst aus
    await flags(true, false);
    expect(await features(owner)).toContain("lab_values");
    expect(await features(owner)).not.toContain("lab_ai");
    await flags(true, true);
    expect(await features(owner)).toContain("lab_ai");
    expect((await c1.client.rpc("my_org_features", { p_org: org })).data).toContain("lab_ai");
    await admin().from("subscriptions").update({ status: "trialing", trial_end: new Date(Date.now() + 86_400_000).toISOString() }).eq("organization_id", org);
    expect(await features(owner)).not.toContain("lab_ai");
    expect(await features(owner)).toContain("lab_values");
    await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
    expect(await features(owner)).toContain("lab_ai");
  });
  it("ohne Tariffunktion nicht enthalten", async () => {
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["lab_values"] });
    expect(await features(owner)).not.toContain("lab_ai");
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["lab_values", "lab_ai"] });
  });
});

describe("Aktivierung je Organisation", () => {
  it("nur Inhaber/Admin; Schalter unabhängig vom Check-in-Assistenten", async () => {
    expect((await coach.client.from("organization_ai_settings").insert({ organization_id: org, lab_import_enabled: true, changed_by: coach.id })).error).not.toBeNull();
    expect((await owner.client.from("organization_ai_settings").insert({ organization_id: org, lab_import_enabled: true, changed_by: owner.id })).error).toBeNull();
    const row = (await admin().from("organization_ai_settings").select("enabled, lab_import_enabled").eq("organization_id", org).single()).data!;
    expect(row).toEqual({ enabled: false, lab_import_enabled: true });
    await c1.client.from("organization_ai_settings").update({ lab_import_enabled: false, changed_by: c1.id }).eq("organization_id", org);
    expect((await admin().from("organization_ai_settings").select("lab_import_enabled").eq("organization_id", org).single()).data!.lab_import_enabled).toBe(true);
  });
});

describe("Einwilligung", () => {
  it("eigener Status, getrennt von der Check-in-Einwilligung, Widerruf wirkt sofort", async () => {
    expect((await c1.client.rpc("my_lab_ai_consent")).data).toBe(false);
    const checkinDoc = (await c1.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_processing").single()).data!;
    await c1.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: checkinDoc.id, granted: true });
    expect((await c1.client.rpc("my_lab_ai_consent")).data).toBe(false);
    const doc = (await c1.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_lab_import").single()).data!;
    expect((await c2.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true })).error).not.toBeNull();
    const rec = await c1.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true }).select("id").single();
    expect(rec.error).toBeNull();
    expect((await c1.client.rpc("my_lab_ai_consent")).data).toBe(true);
    expect((await c2.client.rpc("my_lab_ai_consent")).data).toBe(false);
    await c1.client.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).eq("id", rec.data!.id);
    expect((await c1.client.rpc("my_lab_ai_consent")).data).toBe(false);
  });
  it("nicht für anonyme Aufrufe", async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!);
    expect((await anon.rpc("my_lab_ai_consent")).error).not.toBeNull();
  });
});

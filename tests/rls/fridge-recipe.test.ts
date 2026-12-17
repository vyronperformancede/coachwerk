import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Kühlschrank-Rezept: Schalter + Tariffunktion + Ernährung + kein Testzeitraum; eigene Einwilligung; Monatslimit je Person. */
let owner: TestUser, c1: TestUser, c2: TestUser, outsider: TestUser;
let org: string;
type Status = { available: boolean; reason: string | null; consent: boolean; used: number; limit: number };
const flag = (on: boolean) => admin().from("feature_flags").update({ enabled: on }).eq("key", "module.fridge_ai");
const status = async (u: TestUser) => (await u.client.rpc("my_fridge_recipe_status", { p_org: org })).data as Status;
const consume = async (u: TestUser) => (await admin().rpc("fridge_recipe_consume", { p_org: org, p_user: u.id })).data as string;
const grant = async (u: TestUser) => {
  const doc = (await u.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_fridge_recipe").single()).data!;
  return u.client.from("consent_records").insert({ user_id: u.id, consent_document_id: doc.id, granted: true }).select("id").single();
};

beforeAll(async () => {
  [owner, c1, c2, outsider] = await Promise.all(["fridge-owner", "fridge-c1", "fridge-c2", "fridge-out"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "FridgeRecipe", p_slug: slug("fridge") })).data as string;
  for (const [u, n] of [[c1, "Eins"], [c2, "Zwei"]] as const) {
    await admin().from("clients").insert({ id: randomUUID(), organization_id: org, first_name: n, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
  }
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["nutrition", "fridge_ai"] });
  await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
});
afterAll(async () => {
  await flag(false);
  await admin().from("system_settings").update({ value: { monthly_limit: 20 } }).eq("key", "ai.fridge_recipe");
});

describe("Freischaltung", () => {
  it("standardmäßig aus; nur mit Schalter, Tariffunktion und außerhalb des Testzeitraums", async () => {
    await flag(false);
    expect((await status(c1)).available).toBe(false);
    expect(await consume(c1)).toBe("off");
    await flag(true);
    expect((await status(c1)).available).toBe(true);
    await admin().from("subscriptions").update({ status: "trialing", trial_end: new Date(Date.now() + 86_400_000).toISOString() }).eq("organization_id", org);
    expect((await status(c1)).reason).toBe("trial");
    expect(await consume(c1)).toBe("trial");
    await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["nutrition"] });
    expect((await status(c1)).available).toBe(false);
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["nutrition", "fridge_ai"] });
    expect((await status(c1)).available).toBe(true);
  });
  it("Status nur für Mitglieder, nicht anonym; Verbrauch nur für Systemprozesse", async () => {
    expect((await outsider.client.rpc("my_fridge_recipe_status", { p_org: org })).error).not.toBeNull();
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!);
    expect((await anon.rpc("my_fridge_recipe_status", { p_org: org })).error).not.toBeNull();
    expect((await c1.client.rpc("fridge_recipe_consume", { p_org: org, p_user: c1.id })).error).not.toBeNull();
  });
});

describe("Einwilligung und Limit", () => {
  it("ohne eigene Einwilligung kein Scan; Einwilligung anderer zählt nicht", async () => {
    await flag(true);
    expect(await consume(c1)).toBe("no_consent");
    const doc = (await c1.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_fridge_recipe").single()).data!;
    expect((await c2.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true })).error).not.toBeNull();
    const rec = await grant(c1);
    expect(rec.error).toBeNull();
    expect((await status(c1)).consent).toBe(true);
    expect((await status(c2)).consent).toBe(false);
    expect(await consume(c2)).toBe("no_consent");
  });
  it("Monatslimit je Person; Zählung nicht direkt les- oder schreibbar", async () => {
    await admin().from("system_settings").update({ value: { monthly_limit: 2 } }).eq("key", "ai.fridge_recipe");
    expect(await consume(c1)).toBe("ok");
    expect(await consume(c1)).toBe("ok");
    expect(await consume(c1)).toBe("limit");
    expect(await status(c1)).toMatchObject({ used: 2, limit: 2 });
    await grant(c2);
    expect(await consume(c2)).toBe("ok"); // eigenes Limit je Person
    expect((await c1.client.from("fridge_recipe_usage").select("id")).data).toEqual([]);
    expect((await c1.client.from("fridge_recipe_usage").insert({ organization_id: org, user_id: c1.id })).error).not.toBeNull();
    expect((await owner.client.from("fridge_recipe_usage").select("id")).data).toEqual([]);
  });
  it("Widerruf wirkt sofort", async () => {
    await admin().from("system_settings").update({ value: { monthly_limit: 20 } }).eq("key", "ai.fridge_recipe");
    const recs = (await c2.client.from("consent_records").select("id, consent_documents!inner(kind)").eq("consent_documents.kind", "ai_fridge_recipe")).data!;
    await c2.client.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).in("id", recs.map((r) => r.id));
    expect(await consume(c2)).toBe("no_consent");
  });
});

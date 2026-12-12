import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** KI-Assistent: Tarif + globaler Schalter + kein Testzeitraum; Aktivierung je Organisation; Einwilligung je Kunde. */
let owner: TestUser, coach: TestUser, other: TestUser, c1: TestUser;
let org: string, cl1: string, coachMember: string;
const flag = async (on: boolean) => { await admin().from("feature_flags").update({ enabled: on }).eq("key", "module.ai_assistant"); };
const features = async (u: TestUser) => ((await u.client.rpc("my_entitlements", { p_org: org })).data as { features: string[] }).features;

beforeAll(async () => {
  [owner, coach, other, c1] = await Promise.all(["ai-owner", "ai-coach", "ai-other", "ai-c1"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "AI", p_slug: slug("ai") })).data as string;
  cl1 = randomUUID();
  await admin().from("clients").insert({ id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: c1.id, role: "client" });
  coachMember = (await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single()).data!.id;
  await admin().from("organization_members").insert({ organization_id: org, user_id: other.id, role: "coach" });
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: cl1, member_id: coachMember, is_primary: true });
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["ai_assistant"] });
});
afterAll(async () => { await flag(false); });

describe("Freischaltung", () => {
  it("nur mit globalem Schalter und nicht im Testzeitraum", async () => {
    await flag(false);
    await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
    expect(await features(owner)).not.toContain("ai_assistant");
    await flag(true);
    expect(await features(owner)).toContain("ai_assistant");
    await admin().from("subscriptions").update({ status: "trialing", trial_end: new Date(Date.now() + 86_400_000).toISOString() }).eq("organization_id", org);
    expect(await features(owner)).not.toContain("ai_assistant");
    await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
    expect(await features(owner)).toContain("ai_assistant");
  });

  it("Kontingent-Funktion ist nur für Systemprozesse ausführbar", async () => {
    expect((await owner.client.rpc("ai_consume_quota", { p_org: org, p_feature: "summarize_checkins" })).error).not.toBeNull();
  });
});

describe("Aktivierung je Organisation", () => {
  it("nur mit organization.manage und nur im eigenen Namen", async () => {
    expect((await coach.client.from("organization_ai_settings").insert({ organization_id: org, enabled: true, changed_by: coach.id })).error).not.toBeNull();
    expect((await owner.client.from("organization_ai_settings").insert({ organization_id: org, enabled: true, changed_by: coach.id })).error).not.toBeNull();
    expect((await owner.client.from("organization_ai_settings").insert({ organization_id: org, enabled: true, changed_by: owner.id })).error).toBeNull();
    // Mitglieder (auch Kunden) sehen den Status, Fremde nicht
    expect((await c1.client.from("organization_ai_settings").select("enabled")).data).toEqual([{ enabled: true }]);
    const stranger = await createUser("ai-stranger");
    expect((await stranger.client.from("organization_ai_settings").select("enabled")).data).toEqual([]);
    await coach.client.from("organization_ai_settings").update({ enabled: false, changed_by: coach.id }).eq("organization_id", org);
    expect((await admin().from("organization_ai_settings").select("enabled").eq("organization_id", org).single()).data!.enabled).toBe(true);
  });
});

describe("Einwilligung des Kunden", () => {
  it("nur der Kunde willigt ein; Coach sieht nur ja/nein; Widerruf wirkt sofort", async () => {
    expect((await coach.client.rpc("client_ai_consent", { p_client: cl1 })).data).toBe(false);
    // nicht zugewiesener Coach ohne Recht auf alle Kunden: kein Zugriff
    expect((await other.client.rpc("client_ai_consent", { p_client: cl1 })).error).not.toBeNull();
    const doc = (await c1.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_processing").single()).data!;
    // Coach kann nicht im Namen des Kunden einwilligen
    expect((await coach.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true })).error).not.toBeNull();
    const rec = await c1.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true }).select("id").single();
    expect(rec.error).toBeNull();
    expect((await coach.client.rpc("client_ai_consent", { p_client: cl1 })).data).toBe(true);
    // Inhalte der Einwilligungen bleiben privat
    expect((await coach.client.from("consent_records").select("id").eq("user_id", c1.id)).data).toEqual([]);
    await c1.client.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).eq("id", rec.data!.id);
    expect((await coach.client.rpc("client_ai_consent", { p_client: cl1 })).data).toBe(false);
  });
});

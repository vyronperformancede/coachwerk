import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** KI-Planentwurf: Schalter + Tarif + kein Testzeitraum + Aktivierung + Einwilligung + Kontingent; nur Systemprozesse verbrauchen. */
let owner: TestUser, coach: TestUser, other: TestUser, c1: TestUser, stranger: TestUser;
let org: string, cl1: string;
const flag = async (on: boolean) => { await admin().from("feature_flags").update({ enabled: on }).eq("key", "module.ai_plan_draft"); };
const status = async (u: TestUser) => u.client.rpc("ai_plan_draft_status", { p_client: cl1 });
const consume = async () => (await admin().rpc("ai_plan_draft_consume", { p_client: cl1 })).data;

beforeAll(async () => {
  [owner, coach, other, c1, stranger] = await Promise.all(["pd-owner", "pd-coach", "pd-other", "pd-c1", "pd-stranger"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "PD", p_slug: slug("pd") })).data as string;
  cl1 = randomUUID();
  await admin().from("clients").insert({ id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: c1.id, role: "client" });
  const coachMember = (await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single()).data!.id;
  await admin().from("organization_members").insert({ organization_id: org, user_id: other.id, role: "coach" });
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: cl1, member_id: coachMember, is_primary: true });
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["ai_plan_draft"], ai_requests_month: 2 });
  await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
});
afterAll(async () => { await flag(false); });

describe("KI-Planentwurf", () => {
  it("Status nur für berechtigte Teammitglieder", async () => {
    await flag(false);
    expect((await status(coach)).data).toMatchObject({ reason: "off", linked: true, consent: false });
    expect((await status(other)).error).not.toBeNull();
    expect((await status(c1)).error).not.toBeNull();
    expect((await status(stranger)).error).not.toBeNull();
  });

  it("Schalter, Testzeitraum und Aktivierung je Organisation", async () => {
    await flag(true);
    await admin().from("subscriptions").update({ status: "trialing", trial_end: new Date(Date.now() + 86_400_000).toISOString() }).eq("organization_id", org);
    expect((await status(coach)).data.reason).toBe("trial");
    await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
    expect((await status(coach)).data.reason).toBe("org_disabled");
    expect((await c1.client.rpc("my_ai_plan_draft_offered", { p_org: org })).data).toBe(false);
    // Coach ohne organization.manage kann nicht aktivieren
    expect((await coach.client.from("organization_ai_settings").upsert({ organization_id: org, plan_draft_enabled: true, changed_by: coach.id })).error).not.toBeNull();
    expect((await owner.client.from("organization_ai_settings").upsert({ organization_id: org, plan_draft_enabled: true, changed_by: owner.id })).error).toBeNull();
    expect((await status(coach)).data.reason).toBeNull();
    expect((await c1.client.rpc("my_ai_plan_draft_offered", { p_org: org })).data).toBe(true);
    expect((await stranger.client.rpc("my_ai_plan_draft_offered", { p_org: org })).data).toBe(false);
  });

  it("Verbrauch nur durch Systemprozesse, mit Einwilligung und Kontingent", async () => {
    expect((await coach.client.rpc("ai_plan_draft_consume", { p_client: cl1 })).error).not.toBeNull();
    expect((await owner.client.rpc("ai_plan_draft_consume", { p_client: cl1 })).error).not.toBeNull();
    expect(await consume()).toBe("no_consent");
    const doc = (await c1.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_plan_draft").single()).data!;
    expect((await coach.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true })).error).not.toBeNull();
    const rec = await c1.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true }).select("id").single();
    expect(rec.error).toBeNull();
    expect((await status(coach)).data.consent).toBe(true);
    expect(await consume()).toBe("ok");
    expect(await consume()).toBe("ok");
    expect(await consume()).toBe("quota");
    await c1.client.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).eq("id", rec.data!.id);
    expect(await consume()).toBe("no_consent");
    await flag(false);
    expect(await consume()).toBe("off");
  });
});

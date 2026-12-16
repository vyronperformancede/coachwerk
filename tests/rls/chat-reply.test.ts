import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * KI-Antwortvorschläge im Chat: Schalter + Tariffunktion + kein Testzeitraum + Aktivierung der Organisation;
 * Einwilligung je Kunde (nur für Teammitglieder mit Zugriff abfragbar); Stil-Hinweise nur für die eigene Person.
 */
let owner: TestUser, c1: TestUser, c2: TestUser, outsider: TestUser, otherOwner: TestUser;
let org: string, otherOrg: string;
const client1 = randomUUID(), client2 = randomUUID();
const flag = (on: boolean) => admin().from("feature_flags").update({ enabled: on }).eq("key", "module.ai_chat_reply");
const status = async (u: TestUser, o = org) => (await u.client.rpc("chat_reply_status", { p_org: o })).data as string;
const offer = async (u: TestUser) => (await u.client.rpc("my_chat_reply_consent_offer", { p_org: org })).data as { offered: boolean; consent: boolean };
const consented = async (u: TestUser, ids: string[]) => ((await u.client.rpc("chat_reply_consented_clients", { p_clients: ids })).data ?? []) as string[];
const grant = async (u: TestUser) => {
  const doc = (await u.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_chat_reply").single()).data!;
  return u.client.from("consent_records").insert({ user_id: u.id, consent_document_id: doc.id, granted: true }).select("id").single();
};

beforeAll(async () => {
  [owner, c1, c2, outsider, otherOwner] = await Promise.all(["chat-ai-owner", "chat-ai-c1", "chat-ai-c2", "chat-ai-out", "chat-ai-other"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "ChatAi", p_slug: slug("chatai") })).data as string;
  otherOrg = (await otherOwner.client.rpc("create_organization", { p_name: "ChatAiOther", p_slug: slug("chatai2") })).data as string;
  for (const [u, id, n] of [[c1, client1, "Eins"], [c2, client2, "Zwei"]] as const) {
    await admin().from("clients").insert({ id, organization_id: org, first_name: n, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
  }
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["ai_chat_reply"] });
  await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
});
afterAll(async () => { await flag(false); });

describe("Freischaltung", () => {
  it("standardmäßig aus; danach Testzeitraum, Tarif und Aktivierung der Organisation nötig", async () => {
    await flag(false);
    expect(await status(owner)).toBe("off");
    await flag(true);
    expect(await status(owner)).toBe("org_disabled");
    await admin().from("subscriptions").update({ status: "trialing", trial_end: new Date(Date.now() + 86_400_000).toISOString() }).eq("organization_id", org);
    expect(await status(owner)).toBe("trial");
    await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: [] });
    expect(await status(owner)).toBe("off");
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["ai_chat_reply"] });
    // Kunden können die Organisation nicht aktivieren, der Inhaber schon
    expect((await c1.client.from("organization_ai_settings").upsert({ organization_id: org, chat_replies_enabled: true, changed_by: c1.id })).error).not.toBeNull();
    expect((await owner.client.from("organization_ai_settings").upsert({ organization_id: org, chat_replies_enabled: true, changed_by: owner.id })).error).toBeNull();
    expect(await status(owner)).toBe("ready");
  });
  it("Status nur für Teammitglieder mit Nachrichtenrecht, nicht anonym, nicht fremde Organisationen", async () => {
    expect((await c1.client.rpc("chat_reply_status", { p_org: org })).error).not.toBeNull();
    expect((await outsider.client.rpc("chat_reply_status", { p_org: org })).error).not.toBeNull();
    expect((await otherOwner.client.rpc("chat_reply_status", { p_org: org })).error).not.toBeNull();
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!);
    expect((await anon.rpc("chat_reply_status", { p_org: org })).error).not.toBeNull();
    expect(await status(otherOwner, otherOrg)).toBe("off");
  });
});

describe("Einwilligung je Kunde", () => {
  it("Kunde sieht das Angebot erst, wenn der Coach die Funktion nutzt", async () => {
    await flag(false);
    expect(await offer(c1)).toEqual({ offered: false, consent: false });
    await flag(true);
    expect(await offer(c1)).toEqual({ offered: true, consent: false });
    expect((await outsider.client.rpc("my_chat_reply_consent_offer", { p_org: org })).error).not.toBeNull();
  });
  it("nur eigene Einwilligung; Coach sieht nur einwilligende eigene Kunden", async () => {
    expect(await consented(owner, [client1, client2])).toEqual([]);
    const doc = (await c1.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_chat_reply").single()).data!;
    expect((await c2.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true })).error).not.toBeNull();
    expect((await grant(c1)).error).toBeNull();
    expect(await offer(c1)).toEqual({ offered: true, consent: true });
    expect(await consented(owner, [client1, client2])).toEqual([client1]);
    // Fremde Organisation und Kunden erfahren nichts
    expect(await consented(otherOwner, [client1, client2])).toEqual([]);
    expect(await consented(c2, [client1])).toEqual([]);
  });
  it("Widerruf wirkt sofort", async () => {
    const recs = (await c1.client.from("consent_records").select("id, consent_documents!inner(kind)").eq("consent_documents.kind", "ai_chat_reply")).data!;
    await c1.client.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).in("id", recs.map((r) => r.id));
    expect(await consented(owner, [client1])).toEqual([]);
  });
});

describe("Stil-Hinweise", () => {
  it("nur die eigene Person liest und schreibt; Kunden und Fremde nicht", async () => {
    expect((await owner.client.from("coach_reply_styles").upsert({ organization_id: org, user_id: owner.id, notes: "kurz, Du-Form" })).error).toBeNull();
    expect((await owner.client.from("coach_reply_styles").select("notes").eq("organization_id", org)).data).toEqual([{ notes: "kurz, Du-Form" }]);
    expect((await c1.client.from("coach_reply_styles").insert({ organization_id: org, user_id: c1.id, notes: "x" })).error).not.toBeNull();
    expect((await c1.client.from("coach_reply_styles").select("notes")).data).toEqual([]);
    expect((await otherOwner.client.from("coach_reply_styles").select("notes")).data).toEqual([]);
    expect((await otherOwner.client.from("coach_reply_styles").insert({ organization_id: org, user_id: otherOwner.id, notes: "x" })).error).not.toBeNull();
    // Besitzer oder Organisation lassen sich nicht umschreiben
    expect((await owner.client.from("coach_reply_styles").update({ organization_id: otherOrg }).eq("organization_id", org)).error).not.toBeNull();
  });
});

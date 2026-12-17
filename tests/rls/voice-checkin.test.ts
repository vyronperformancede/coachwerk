import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Check-in per Sprache: Schalter + Tarif + kein Testzeitraum + Aktivierung + Einwilligung + Kontingent; Schreiben nur durch Systemprozesse. */
let owner: TestUser, coach: TestUser, other: TestUser, c1: TestUser, c2: TestUser;
let org: string, cl1: string, cl2: string, ci1: string, ci2: string;
const flag = async (on: boolean) => { await admin().from("feature_flags").update({ enabled: on }).eq("key", "module.ai_voice_checkin"); };
const consume = async (checkin = ci1, user = c1.id) => (await admin().rpc("voice_checkin_consume", { p_checkin: checkin, p_user: user })).data;
const save = async (checkin = ci1, user = c1.id) => (await admin().rpc("voice_checkin_save", {
  p_checkin: checkin, p_user: user, p_transcript: "Heute 82,4 Kilo, Schlaf mittel.", p_summary: "Gute Woche.", p_points: ["Knie"], p_filled: ["weight"],
})).data;
const QUESTIONS = [{ key: "weight", kind: "number", label: "Gewicht", required: false, config: { min: 20, max: 400 } }];

beforeAll(async () => {
  [owner, coach, other, c1, c2] = await Promise.all(["vc-owner", "vc-coach", "vc-other", "vc-c1", "vc-c2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "VC", p_slug: slug("vc") })).data as string;
  [cl1, cl2, ci1, ci2] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await admin().from("clients").insert([
    { id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" },
    { id: cl2, organization_id: org, first_name: "Zwei", user_id: c2.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([{ organization_id: org, user_id: c1.id, role: "client" }, { organization_id: org, user_id: c2.id, role: "client" }]);
  const coachMember = (await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single()).data!.id;
  await admin().from("organization_members").insert({ organization_id: org, user_id: other.id, role: "coach" });
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: cl1, member_id: coachMember, is_primary: true });
  await admin().from("checkins").insert([
    { id: ci1, organization_id: org, client_id: cl1, title: "Woche", questions: QUESTIONS, due_date: "2026-12-20" },
    { id: ci2, organization_id: org, client_id: cl2, title: "Woche", questions: QUESTIONS, due_date: "2026-12-20" },
  ]);
  await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["ai_voice_checkin"], ai_requests_month: 2 });
  await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
});
afterAll(async () => { await flag(false); });

describe("Check-in per Sprache", () => {
  it("Status nur für Teammitglieder; aus, solange der Schalter aus ist", async () => {
    await flag(false);
    expect((await coach.client.rpc("voice_checkin_status", { p_org: org })).data).toBe("off");
    expect((await c1.client.rpc("voice_checkin_status", { p_org: org })).error).not.toBeNull();
    expect((await c1.client.rpc("my_voice_checkin_offer", { p_org: org })).data).toMatchObject({ offered: false, consent: false });
    expect(await consume()).toBe("off");
  });

  it("Testzeitraum und Aktivierung je Organisation", async () => {
    await flag(true);
    await admin().from("subscriptions").update({ status: "trialing", trial_end: new Date(Date.now() + 86_400_000).toISOString() }).eq("organization_id", org);
    expect((await coach.client.rpc("voice_checkin_status", { p_org: org })).data).toBe("trial");
    await admin().from("subscriptions").update({ status: "active" }).eq("organization_id", org);
    expect((await coach.client.rpc("voice_checkin_status", { p_org: org })).data).toBe("org_disabled");
    expect((await coach.client.from("organization_ai_settings").upsert({ organization_id: org, voice_checkin_enabled: true, changed_by: coach.id })).error).not.toBeNull();
    expect((await owner.client.from("organization_ai_settings").upsert({ organization_id: org, voice_checkin_enabled: true, changed_by: owner.id })).error).toBeNull();
    expect((await coach.client.rpc("voice_checkin_status", { p_org: org })).data).toBe("ready");
    expect((await c1.client.rpc("my_voice_checkin_offer", { p_org: org })).data).toMatchObject({ offered: true, consent: false });
  });

  it("Verbrauch und Speichern nur durch Systemprozesse, nur für eigene Check-ins, mit Einwilligung und Kontingent", async () => {
    expect((await c1.client.rpc("voice_checkin_consume", { p_checkin: ci1, p_user: c1.id })).error).not.toBeNull();
    expect((await c1.client.rpc("voice_checkin_save", { p_checkin: ci1, p_user: c1.id, p_transcript: "x", p_summary: "", p_points: [], p_filled: [] })).error).not.toBeNull();
    expect((await c1.client.from("checkin_voice_notes").insert({ checkin_id: ci1, organization_id: org, client_id: cl1, transcript: "x", summary: "" })).error).not.toBeNull();
    expect(await consume()).toBe("no_consent");
    expect(await consume(ci2, c1.id)).toBe("forbidden");
    const doc = (await c1.client.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_voice_checkin").single()).data!;
    const rec = await c1.client.from("consent_records").insert({ user_id: c1.id, consent_document_id: doc.id, granted: true }).select("id").single();
    expect(rec.error).toBeNull();
    expect((await c1.client.rpc("my_voice_checkin_offer", { p_org: org })).data).toMatchObject({ offered: true, consent: true });
    expect(await consume()).toBe("ok");
    expect(await save()).toBe(true);
    expect(await save(ci2, c1.id)).toBe(false);
    expect(await consume()).toBe("ok");
    expect(await consume()).toBe("quota");
    await c1.client.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).eq("id", rec.data!.id);
    expect(await consume()).toBe("no_consent");
  });

  it("Sichtbarkeit: Kunde selbst; Team erst nach dem Einreichen; andere nie", async () => {
    const read = async (u: TestUser) => (await u.client.from("checkin_voice_notes").select("summary").eq("checkin_id", ci1)).data ?? [];
    expect(await read(c1)).toHaveLength(1);
    expect(await read(coach)).toHaveLength(0);
    expect(await read(c2)).toHaveLength(0);
    await admin().from("checkins").update({ status: "submitted", submitted_at: new Date().toISOString() }).eq("id", ci1);
    expect(await read(coach)).toHaveLength(1);
    expect(await read(owner)).toHaveLength(1);
    expect(await read(other)).toHaveLength(0);
    expect(await read(c2)).toHaveLength(0);
    // Team kann nicht ändern oder löschen, Kunde darf verwerfen, solange bearbeitbar
    await coach.client.from("checkin_voice_notes").delete().eq("checkin_id", ci1);
    expect(await read(c1)).toHaveLength(1);
    await admin().from("checkins").update({ status: "reviewed" }).eq("id", ci1);
    await c1.client.from("checkin_voice_notes").delete().eq("checkin_id", ci1);
    expect(await read(c1)).toHaveLength(1);
    expect(await save()).toBe(false);
    await admin().from("checkins").update({ status: "submitted" }).eq("id", ci1);
    await c1.client.from("checkin_voice_notes").delete().eq("checkin_id", ci1);
    expect(await read(c1)).toHaveLength(0);
  });
});

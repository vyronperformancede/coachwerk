import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/**
 * Coach-Marktplatz Stufe 4: Anfrage → Terminvorschlag → Annahme → Zustimmung beider Seiten.
 * Nur synthetische Daten. Schalter und Mindestanzahl werden gesetzt und danach zurückgesetzt.
 */
let flagBefore = false;
let minBefore: unknown = null;
const setFlag = async (enabled: boolean) =>
  admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });
const planId = async (key: string) => (await admin().from("subscription_plans").select("id").eq("key", key).single()).data!.id as string;

async function createSelf(label: string, plan: string) {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `${label} Muster`, account_type: "self" } });
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  await client.auth.signInWithPassword({ email, password });
  const { data: org } = await client.rpc("create_personal_workspace");
  await admin().from("subscriptions").update({ plan_id: await planId(plan), status: "active", trial_end: null }).eq("organization_id", org as string);
  return { id: data.user!.id, email, client, org: org as string };
}

async function listedCoach(label: string, sa: TestUser) {
  const u = await createUser(label);
  const { data: org } = await u.client.rpc("create_organization", { p_name: `Coach ${label}`, p_slug: slug(label) });
  await u.client.from("coach_listings").insert({
    organization_id: org as string, headline: "Kraft", bio: "Online-Coaching", formats: ["online"], open_slots: 2,
    photo_path: `${org}/listing-${randomUUID()}.webp`, published: true,
  });
  await sa.client.rpc("admin_review_listing", { p_org: org as string, p_approve: true, p_note: "" });
  return { ...u, org: org as string };
}

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const reqRow = async (id: string) => (await admin().from("coach_requests").select("*").eq("id", id).single()).data!;

let sa: TestUser;
let coach: Awaited<ReturnType<typeof listedCoach>>;
let other: Awaited<ReturnType<typeof listedCoach>>;
let premium: Awaited<ReturnType<typeof createSelf>>;
let basic: Awaited<ReturnType<typeof createSelf>>;
let reqId: string;

beforeAll(async () => {
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  minBefore = (await admin().from("system_settings").select("value").eq("key", "marketplace.min_listings").maybeSingle()).data?.value ?? null;
  await setFlag(true);
  await admin().from("system_settings").upsert({ key: "marketplace.min_listings", value: { count: 1 } });
  sa = await createSuperAdmin("req-admin");
  coach = await listedCoach("req-coach", sa);
  other = await listedCoach("req-other", sa);
  premium = await createSelf("req-premium", "consumer_premium");
  basic = await createSelf("req-basic", "consumer_basic");
});
afterAll(async () => {
  await setFlag(flagBefore);
  if (minBefore) await admin().from("system_settings").upsert({ key: "marketplace.min_listings", value: minBefore });
});

describe("Anfrage", () => {
  it("nur Premium, nur mit Einwilligung, nur an sichtbare Coaches", async () => {
    expect((await basic.client.rpc("request_coach", { p_org: coach.org, p_message: "Hallo", p_consent: true })).error).not.toBeNull();
    expect((await premium.client.rpc("request_coach", { p_org: coach.org, p_message: "Hallo", p_consent: false })).error?.message).toContain("consent_required");
    expect((await premium.client.rpc("request_coach", { p_org: premium.org, p_message: "Hallo", p_consent: true })).error).not.toBeNull();
    expect((await coach.client.rpc("request_coach", { p_org: other.org, p_message: "Hallo", p_consent: true })).error).not.toBeNull();
  });

  it("legt Interessent beim Coach an, nur eine laufende Anfrage", async () => {
    const r = await premium.client.rpc("request_coach", { p_org: coach.org, p_message: "Ich möchte Muskeln aufbauen.", p_consent: true });
    expect(r.error).toBeNull();
    reqId = r.data as string;
    const row = await reqRow(reqId);
    expect(row.status).toBe("open");
    const lead = (await admin().from("leads").select("source, email, first_name, status, answers").eq("id", row.lead_id).single()).data!;
    expect(lead).toMatchObject({ source: "coach_finder", email: premium.email.toLowerCase(), first_name: "req-premium", status: "new" });
    expect((await premium.client.rpc("request_coach", { p_org: other.org, p_message: "Zweite", p_consent: true })).error?.message).toContain("request_active");
    // Coach-Team wird benachrichtigt
    expect((await admin().from("notifications").select("id").eq("user_id", coach.id).eq("type_key", "coach.finder_request")).data!.length).toBe(1);
  });

  it("sichtbar für Nutzer und Coach, nicht für andere Coaches", async () => {
    expect((await premium.client.from("coach_requests").select("id").eq("id", reqId)).data).toHaveLength(1);
    expect((await coach.client.from("coach_requests").select("id").eq("id", reqId)).data).toHaveLength(1);
    expect((await other.client.from("coach_requests").select("id").eq("id", reqId)).data).toEqual([]);
    const upd = await premium.client.from("coach_requests").update({ status: "agreed" }).eq("id", reqId).select("id");
    expect(upd.error !== null || (upd.data ?? []).length === 0).toBe(true);
    expect((await premium.client.from("coach_requests").insert({ organization_id: coach.org, requester_id: premium.id, personal_org_id: premium.org, message: "x", consent_at: new Date().toISOString() })).error).not.toBeNull();
    expect((await reqRow(reqId)).status).toBe("open");
    const mine = (await premium.client.rpc("my_coach_request")).data as { id: string; coachName: string; meetingUrl: string | null };
    expect(mine).toMatchObject({ id: reqId, coachName: "Coach req-coach", meetingUrl: null });
  });
});

describe("Termin und Zustimmung", () => {
  it("nur der angefragte Coach schlägt vor; Link muss https sein; Termin im Coach-Kalender", async () => {
    expect((await other.client.rpc("propose_request_slot", { p_request: reqId, p_starts: inHours(24), p_minutes: 30, p_meeting_url: "https://meet.example.org/x", p_note: "" })).error).not.toBeNull();
    expect((await coach.client.rpc("propose_request_slot", { p_request: reqId, p_starts: inHours(24), p_minutes: 30, p_meeting_url: "http://unsicher.example.org", p_note: "" })).error?.message).toContain("invalid_url");
    expect((await coach.client.rpc("propose_request_slot", { p_request: reqId, p_starts: inHours(24), p_minutes: 30, p_meeting_url: "https://meet.example.org/abc", p_note: "Bis morgen" })).error).toBeNull();
    const row = await reqRow(reqId);
    expect(row.status).toBe("proposed");
    const app = (await admin().from("appointments").select("status, lead_id, meeting_url, host_user_id").eq("id", row.appointment_id!).single()).data!;
    expect(app).toMatchObject({ status: "scheduled", lead_id: row.lead_id, meeting_url: "https://meet.example.org/abc", host_user_id: coach.id });
    expect(((await premium.client.rpc("my_coach_request")).data as { meetingUrl: string }).meetingUrl).toBe("https://meet.example.org/abc");
  });

  it("anderen Termin wünschen gibt den reservierten Termin frei", async () => {
    const first = (await reqRow(reqId)).appointment_id!;
    expect((await premium.client.rpc("respond_request_slot", { p_request: reqId, p_accept: false })).error).toBeNull();
    expect((await reqRow(reqId)).status).toBe("open");
    expect((await admin().from("appointments").select("status").eq("id", first).single()).data?.status).toBe("cancelled");
    await coach.client.rpc("propose_request_slot", { p_request: reqId, p_starts: inHours(26), p_minutes: 30, p_meeting_url: "https://meet.example.org/abc", p_note: "" });
    expect((await coach.client.rpc("respond_request_slot", { p_request: reqId, p_accept: true })).error).not.toBeNull();
    expect((await premium.client.rpc("respond_request_slot", { p_request: reqId, p_accept: true })).error).toBeNull();
    expect((await reqRow(reqId)).status).toBe("scheduled");
  });

  it("Zustimmung erst ab Terminbeginn, dann beide Seiten", async () => {
    expect((await premium.client.rpc("agree_coach_request", { p_request: reqId })).error?.message).toContain("too_early");
    const appId = (await reqRow(reqId)).appointment_id!;
    await admin().from("appointments").update({ starts_at: inHours(-1), ends_at: inHours(-0.5) }).eq("id", appId);
    expect((await premium.client.rpc("agree_coach_request", { p_request: reqId })).data).toBe("scheduled");
    expect((await coach.client.rpc("agree_coach_request", { p_request: reqId })).data).toBe("agreed");
    const row = await reqRow(reqId);
    expect(row.user_agreed_at).not.toBeNull();
    expect(row.coach_agreed_at).not.toBeNull();
    expect((await admin().from("leads").select("status").eq("id", row.lead_id).single()).data?.status).toBe("won");
    expect((await admin().from("notifications").select("id").eq("user_id", premium.id).eq("type_key", "client.finder_agreed")).data!.length).toBe(1);
  });

  it("Rücknahme durch den Nutzer beendet die Anfrage; danach neue Anfrage möglich", async () => {
    expect((await premium.client.rpc("decline_coach_request", { p_request: reqId, p_reason: "" })).error).toBeNull();
    expect((await reqRow(reqId)).status).toBe("withdrawn");
    const again = await premium.client.rpc("request_coach", { p_org: other.org, p_message: "Neuer Versuch", p_consent: true });
    expect(again.error).toBeNull();
    expect((await other.client.rpc("decline_coach_request", { p_request: again.data as string, p_reason: "Keine Kapazität" })).error).toBeNull();
    expect((await reqRow(again.data as string)).status).toBe("declined");
  });
});

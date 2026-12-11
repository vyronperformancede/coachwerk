import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/**
 * Coach-Marktplatz Stufe 5: Übernahme per Kennung, Datenimport je Bereich (Kopie), Coaching beenden, Abo-Pause-Status.
 * Nur synthetische Daten. Schalter und Mindestanzahl werden gesetzt und danach zurückgesetzt.
 */
let flagBefore = false;
let minBefore: unknown = null;
const setFlag = async (enabled: boolean) =>
  admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });
const planId = async (key: string) => (await admin().from("subscription_plans").select("id").eq("key", key).single()).data!.id as string;
const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

async function createSelf(label: string) {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `${label} Muster`, account_type: "self" } });
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  await client.auth.signInWithPassword({ email, password });
  const { data: org } = await client.rpc("create_personal_workspace");
  await admin().from("subscriptions").update({ plan_id: await planId("consumer_premium"), status: "active", trial_end: null }).eq("organization_id", org as string);
  const cid = (await admin().from("clients").select("id").eq("organization_id", org as string).single()).data!.id as string;
  const code = (await admin().from("profiles").select("public_code").eq("id", data.user!.id).single()).data!.public_code as string;
  return { id: data.user!.id, email, client, org: org as string, clientId: cid, code };
}

async function agreedRequest(user: Awaited<ReturnType<typeof createSelf>>, coach: TestUser & { org: string }) {
  const { data: id } = await user.client.rpc("request_coach", { p_org: coach.org, p_message: "Hallo", p_consent: true });
  await coach.client.rpc("propose_request_slot", { p_request: id as string, p_starts: inHours(30), p_minutes: 30, p_meeting_url: "https://meet.example.org/x", p_note: "" });
  await user.client.rpc("respond_request_slot", { p_request: id as string, p_accept: true });
  const app = (await admin().from("coach_requests").select("appointment_id").eq("id", id as string).single()).data!.appointment_id as string;
  await admin().from("appointments").update({ starts_at: inHours(-1), ends_at: inHours(-0.5) }).eq("id", app);
  await user.client.rpc("agree_coach_request", { p_request: id as string });
  await coach.client.rpc("agree_coach_request", { p_request: id as string });
  return id as string;
}

let sa: TestUser;
let coach: TestUser & { org: string };
let other: TestUser & { org: string };
let user: Awaited<ReturnType<typeof createSelf>>;
let reqId: string;
let coachClient: string;

beforeAll(async () => {
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  minBefore = (await admin().from("system_settings").select("value").eq("key", "marketplace.min_listings").maybeSingle()).data?.value ?? null;
  await setFlag(true);
  await admin().from("system_settings").upsert({ key: "marketplace.min_listings", value: { count: 1 } });
  sa = await createSuperAdmin("link-admin");
  const mk = async (label: string) => {
    const u = await createUser(label);
    const { data: org } = await u.client.rpc("create_organization", { p_name: `Coach ${label}`, p_slug: slug(label) });
    await u.client.from("coach_listings").insert({ organization_id: org as string, headline: "K", bio: "B", formats: ["online"], open_slots: 2, photo_path: `${org}/listing-${randomUUID()}.webp`, published: true });
    await sa.client.rpc("admin_review_listing", { p_org: org as string, p_approve: true, p_note: "" });
    return { ...u, org: org as string };
  };
  coach = await mk("link-coach");
  other = await mk("link-other");
  user = await createSelf("link-user");

  // Daten im persönlichen Bereich (vom Nutzer selbst erfasst)
  const c = user.client;
  await c.from("body_measurements").insert({ id: randomUUID(), organization_id: user.org, client_id: user.clientId, metric_key: "weight", measured_on: "2026-12-01", value: 82.5, created_by: user.id });
  const habit = randomUUID();
  await c.from("habits").insert({ id: habit, organization_id: user.org, client_id: user.clientId, title: "Wasser", start_date: "2026-12-01", created_by: user.id });
  await c.from("habit_logs").insert({ habit_id: habit, log_date: "2026-12-02", organization_id: user.org, client_id: user.clientId, value: 1 });
  await c.from("water_logs").insert({ organization_id: user.org, client_id: user.clientId, log_date: "2026-12-02", ml: 2000 });
  await admin().from("activities").insert({ id: randomUUID(), organization_id: user.org, client_id: user.clientId, activity_type: "running", status: "completed", performed_on: "2026-12-03", duration_min: 30 });
  const session = randomUUID();
  await admin().from("workout_sessions").insert({ id: session, organization_id: user.org, client_id: user.clientId, title: "Ganzkörper", status: "completed", started_at: inHours(-50), finished_at: inHours(-49) });
  await admin().from("workout_sets").insert({ id: randomUUID(), session_id: session, organization_id: user.org, client_id: user.clientId, exercise_name: "Kniebeuge", set_index: 1, weight_kg: 80, reps: 5, completed: true });

  reqId = await agreedRequest(user, coach);
});
afterAll(async () => {
  await setFlag(flagBefore);
  if (minBefore) await admin().from("system_settings").upsert({ key: "marketplace.min_listings", value: minBefore });
});

const req = async () => (await admin().from("coach_requests").select("*").eq("id", reqId).single()).data!;

describe("Übernahme", () => {
  it("nur der Coach, nur mit passender Kennung", async () => {
    expect((await other.client.rpc("link_coach_request", { p_request: reqId, p_code: user.code })).error).not.toBeNull();
    expect((await user.client.rpc("link_coach_request", { p_request: reqId, p_code: user.code })).error).not.toBeNull();
    expect((await coach.client.rpc("link_coach_request", { p_request: reqId, p_code: "A1-AAAA-AAAA" })).error?.message).toContain("code_mismatch");
  });

  it("legt Kundenakte und Mitgliedschaft an; Abo ohne Stripe bleibt unverändert", async () => {
    const r = await coach.client.rpc("link_coach_request", { p_request: reqId, p_code: ` ${user.code.toLowerCase()} ` });
    expect(r.error).toBeNull();
    coachClient = r.data as string;
    const row = await req();
    expect(row).toMatchObject({ status: "linked", client_id: coachClient, billing_state: "none" });
    expect((await admin().from("clients").select("user_id, status").eq("id", coachClient).single()).data).toEqual({ user_id: user.id, status: "active" });
    expect((await admin().from("organization_members").select("role, status").eq("organization_id", coach.org).eq("user_id", user.id).single()).data).toEqual({ role: "client", status: "active" });
    // Vor dem Import sieht der Coach keine Tracking-Daten
    expect((await coach.client.from("body_measurements").select("id").eq("client_id", coachClient)).data).toEqual([]);
    expect((await coach.client.from("body_measurements").select("id").eq("client_id", user.clientId)).data).toEqual([]);
  });

  it("keine zweite Anfrage, solange die Betreuung läuft", async () => {
    expect((await user.client.rpc("request_coach", { p_org: other.org, p_message: "x", p_consent: true })).error?.message).toContain("request_active");
  });
});

describe("Datenimport", () => {
  it("nur der Nutzer, nur bekannte Bereiche", async () => {
    expect((await coach.client.rpc("import_personal_data", { p_request: reqId, p_categories: ["measurements"] })).error).not.toBeNull();
    expect((await user.client.rpc("import_personal_data", { p_request: reqId, p_categories: ["lab"] })).error?.message).toContain("invalid_category");
  });

  it("kopiert nur gewählte Bereiche; persönlicher Bereich bleibt erhalten", async () => {
    const r = await user.client.rpc("import_personal_data", { p_request: reqId, p_categories: ["measurements", "habits", "workouts", "activities"] });
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ measurements: 1, habits: 1, workouts: 1, activities: 1 });
    expect((await coach.client.from("body_measurements").select("value, source").eq("client_id", coachClient)).data).toEqual([{ value: 82.5, source: "import" }]);
    expect((await coach.client.from("habit_logs").select("value").eq("client_id", coachClient)).data).toHaveLength(1);
    expect((await coach.client.from("workout_sets").select("exercise_name, weight_kg").eq("client_id", coachClient)).data).toEqual([{ exercise_name: "Kniebeuge", weight_kg: 80 }]);
    expect((await admin().from("water_logs").select("ml").eq("client_id", coachClient)).data).toEqual([]);
    expect((await admin().from("body_measurements").select("id").eq("client_id", user.clientId)).data).toHaveLength(1);
    expect((await req()).import_categories).toEqual(expect.arrayContaining(["measurements", "habits", "workouts", "activities"]));
    expect((await user.client.rpc("import_personal_data", { p_request: reqId, p_categories: ["nutrition"] })).error?.message).toContain("already_imported");
  });
});

describe("Ende der Betreuung und Abo-Pause", () => {
  it("Ende durch den Nutzer entfernt die Mitgliedschaft beim Coach, Daten beim Coach bleiben", async () => {
    expect((await other.client.rpc("end_coaching", { p_request: reqId, p_reason: "" })).error).not.toBeNull();
    expect((await user.client.rpc("end_coaching", { p_request: reqId, p_reason: "Ziel erreicht" })).error).toBeNull();
    expect((await req()).status).toBe("ended");
    expect((await admin().from("organization_members").select("status").eq("organization_id", coach.org).eq("user_id", user.id).single()).data?.status).toBe("removed");
    expect((await coach.client.from("body_measurements").select("id").eq("client_id", coachClient)).data).toHaveLength(1);
  });

  it("bezahltes Abo: Übernahme → Pause angefordert, Ende → Fortsetzung angefordert; erneute Übernahme beim selben Coach", async () => {
    await admin().from("subscriptions").update({ stripe_subscription_id: `sub_Test${randomUUID().slice(0, 8)}` }).eq("organization_id", user.org);
    const id2 = await agreedRequest(user, coach);
    expect((await coach.client.rpc("link_coach_request", { p_request: id2, p_code: user.code })).data).toBe(coachClient);
    expect((await admin().from("coach_requests").select("billing_state").eq("id", id2).single()).data?.billing_state).toBe("pause_pending");
    expect((await admin().from("organization_members").select("status").eq("organization_id", coach.org).eq("user_id", user.id).single()).data?.status).toBe("active");
    // Server meldet erfolgreiche Pause
    await admin().from("coach_requests").update({ billing_state: "paused" }).eq("id", id2);
    expect((await user.client.from("coach_requests").update({ billing_state: "none" }).eq("id", id2).select("id")).data ?? []).toEqual([]);
    expect((await coach.client.rpc("end_coaching", { p_request: id2, p_reason: "" })).error).toBeNull();
    expect((await admin().from("coach_requests").select("billing_state, status").eq("id", id2).single()).data).toEqual({ billing_state: "resume_pending", status: "ended" });
  });
});

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/**
 * Coach-Bewertungen im Marktplatz: nur nach echter Betreuung über „Coach finden“, Prüfung durch den Super-Admin,
 * Antwort und Meldung durch den Coach, Anzeige im Steckbrief ohne Nutzer-ID. Nur synthetische Daten.
 */
let flagBefore = false;
let minBefore: unknown = null;
const setFlag = async (enabled: boolean) =>
  admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });
const planId = async (key: string) => (await admin().from("subscription_plans").select("id").eq("key", key).single()).data!.id as string;
const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

async function createSelf(label: string, fullName: string) {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName, account_type: "self" } });
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  await client.auth.signInWithPassword({ email, password });
  const { data: org } = await client.rpc("create_personal_workspace");
  await admin().from("subscriptions").update({ plan_id: await planId("consumer_premium"), status: "active", trial_end: null }).eq("organization_id", org as string);
  const code = (await admin().from("profiles").select("public_code").eq("id", data.user!.id).single()).data!.public_code as string;
  return { id: data.user!.id, client, org: org as string, code };
}
type Self = Awaited<ReturnType<typeof createSelf>>;

async function agreedRequest(user: Self, coach: TestUser & { org: string }) {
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
let user: Self;
let viewer: Self;
let reqId: string;
let reviewId: string;

beforeAll(async () => {
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  minBefore = (await admin().from("system_settings").select("value").eq("key", "marketplace.min_listings").maybeSingle()).data?.value ?? null;
  await setFlag(true);
  await admin().from("system_settings").upsert({ key: "marketplace.min_listings", value: { count: 1 } });
  sa = await createSuperAdmin("review-admin");
  const mk = async (label: string) => {
    const u = await createUser(label);
    const { data: org } = await u.client.rpc("create_organization", { p_name: `Coach ${label}`, p_slug: slug(label) });
    await u.client.from("coach_listings").insert({ organization_id: org as string, headline: "K", bio: "B", formats: ["online"], open_slots: 2, photo_path: `${org}/listing-${randomUUID()}.webp`, published: true });
    await sa.client.rpc("admin_review_listing", { p_org: org as string, p_approve: true, p_note: "" });
    return { ...u, org: org as string };
  };
  coach = await mk("review-coach");
  other = await mk("review-other");
  user = await createSelf("review-user", "Erika Mustermann");
  viewer = await createSelf("review-viewer", "Max Beispiel");
  reqId = await agreedRequest(user, coach);
});
afterAll(async () => {
  await setFlag(flagBefore);
  if (minBefore) await admin().from("system_settings").upsert({ key: "marketplace.min_listings", value: minBefore });
});

const review = async () => (await admin().from("coach_reviews").select("*").eq("id", reviewId).single()).data!;

describe("Wer darf bewerten", () => {
  it("nicht vor der Übernahme, nicht direkt danach, nicht fremde Personen", async () => {
    expect((await user.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 5, p_body: "Top", p_show_name: true })).error?.message).toContain("not_eligible");
    expect((await coach.client.rpc("link_coach_request", { p_request: reqId, p_code: user.code })).error).toBeNull();
    expect((await user.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 5, p_body: "Top", p_show_name: true })).error?.message).toContain("not_eligible");
    expect((await user.client.rpc("my_coach_review", { p_request: reqId })).data).toMatchObject({ eligible: false, review: null });
    // 14 Tage Betreuung simulieren
    await admin().from("coach_requests").update({ linked_at: new Date(Date.now() - 15 * 86400_000).toISOString() }).eq("id", reqId);
    expect((await viewer.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 1, p_body: "x", p_show_name: true })).error?.message).toContain("forbidden");
    expect((await coach.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 5, p_body: "x", p_show_name: true })).error?.message).toContain("forbidden");
  });

  it("keine direkten Schreibzugriffe auf die Tabelle", async () => {
    const { error } = await user.client.from("coach_reviews").insert({ organization_id: coach.org, request_id: reqId, author_id: user.id, rating: 5, status: "approved" });
    expect(error).not.toBeNull();
  });

  it("ungültige Sterne und HTML werden abgelehnt", async () => {
    expect((await user.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 6, p_body: "", p_show_name: true })).error?.message).toContain("invalid_rating");
    expect((await user.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 4, p_body: "<script>", p_show_name: true })).error?.message).toContain("invalid_body");
  });

  it("nach 14 Tagen: Bewertung wird angelegt und wartet auf Prüfung; Name als Vorname + Initial", async () => {
    const r = await user.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 2, p_body: "Kaum erreichbar.", p_show_name: true });
    expect(r.error).toBeNull();
    reviewId = r.data as string;
    expect(await review()).toMatchObject({ status: "pending", rating: 2, display_name: "Erika M.", organization_id: coach.org });
    // ungeprüft nicht sichtbar
    expect((await viewer.client.rpc("coach_finder_reviews", { p_org: coach.org })).data).toEqual([]);
    expect((await viewer.client.rpc("coach_finder_profile", { p_org: coach.org })).data).toMatchObject({ ratingCount: 0 });
  });
});

describe("Prüfung durch den Super-Admin", () => {
  it("nur Super-Admin; Ablehnung braucht Begründung", async () => {
    expect((await coach.client.rpc("admin_moderate_review", { p_review: reviewId, p_action: "approve", p_note: "" })).error).not.toBeNull();
    expect((await user.client.rpc("admin_list_reviews")).error).not.toBeNull();
    expect((await sa.client.rpc("admin_moderate_review", { p_review: reviewId, p_action: "reject", p_note: "" })).error?.message).toContain("note_required");
    const list = (await sa.client.rpc("admin_list_reviews")).data as { pending: { id: string }[] };
    expect(list.pending.map((p) => p.id)).toContain(reviewId);
  });

  it("Freigabe macht die Bewertung sichtbar, ohne Nutzer-ID; Durchschnitt im Steckbrief", async () => {
    expect((await sa.client.rpc("admin_moderate_review", { p_review: reviewId, p_action: "approve", p_note: "" })).error).toBeNull();
    const list = (await viewer.client.rpc("coach_finder_reviews", { p_org: coach.org })).data as Record<string, unknown>[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ rating: 2, body: "Kaum erreichbar.", displayName: "Erika M." });
    expect(JSON.stringify(list)).not.toContain(user.id);
    expect((await viewer.client.rpc("coach_finder_profile", { p_org: coach.org })).data).toMatchObject({ ratingAvg: 2, ratingCount: 1 });
    // Andere Nutzer lesen die Tabelle nicht direkt
    expect((await viewer.client.from("coach_reviews").select("id")).data).toEqual([]);
    expect((await coach.client.from("coach_reviews").select("id")).data).toEqual([]);
    // Benachrichtigungen
    expect((await admin().from("notifications").select("type_key").eq("user_id", user.id).eq("type_key", "client.review_approved")).data).toHaveLength(1);
    expect((await admin().from("notifications").select("type_key").eq("user_id", coach.id).eq("type_key", "coach.review_published")).data).toHaveLength(1);
  });

  it("anonym: Name wird nicht ausgegeben", async () => {
    await user.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 3, p_body: "Geht so.", p_show_name: false });
    expect((await review()).status).toBe("pending");
    expect((await viewer.client.rpc("coach_finder_reviews", { p_org: coach.org })).data).toEqual([]);
    await sa.client.rpc("admin_moderate_review", { p_review: reviewId, p_action: "approve", p_note: "" });
    const list = (await viewer.client.rpc("coach_finder_reviews", { p_org: coach.org })).data as Record<string, unknown>[];
    expect(list[0]).toMatchObject({ rating: 3, displayName: null });
  });
});

describe("Coach: sehen, antworten, melden", () => {
  it("fremder Coach kann weder sehen noch antworten", async () => {
    expect((await other.client.rpc("org_coach_reviews", { p_org: coach.org })).error).not.toBeNull();
    expect((await other.client.rpc("reply_coach_review", { p_review: reviewId, p_reply: "x" })).error).not.toBeNull();
    expect((await other.client.rpc("report_coach_review", { p_review: reviewId, p_reason: "Das stimmt so nicht." })).error).not.toBeNull();
  });

  it("eigener Coach sieht Bewertungen ohne Nutzer-ID und antwortet öffentlich", async () => {
    const own = (await coach.client.rpc("org_coach_reviews", { p_org: coach.org })).data as { reviews: Record<string, unknown>[]; summary: { ratingCount: number } };
    expect(own.summary.ratingCount).toBe(1);
    expect(JSON.stringify(own)).not.toContain(user.id);
    expect((await coach.client.rpc("reply_coach_review", { p_review: reviewId, p_reply: "Danke für das Feedback." })).error).toBeNull();
    const list = (await viewer.client.rpc("coach_finder_reviews", { p_org: coach.org })).data as Record<string, unknown>[];
    expect(list[0]).toMatchObject({ reply: "Danke für das Feedback." });
  });

  it("Melden braucht Begründung; Coach kann nicht löschen", async () => {
    expect((await coach.client.rpc("report_coach_review", { p_review: reviewId, p_reason: "kurz" })).error?.message).toContain("reason_required");
    expect((await coach.client.rpc("report_coach_review", { p_review: reviewId, p_reason: "Diese Person war nie bei mir im Training." })).error).toBeNull();
    expect((await coach.client.rpc("report_coach_review", { p_review: reviewId, p_reason: "Diese Person war nie bei mir im Training." })).error?.message).toContain("already_reported");
    expect((await coach.client.rpc("delete_my_coach_review", { p_review: reviewId })).error).not.toBeNull();
    // Gemeldet bleibt sichtbar, bis der Super-Admin entscheidet
    expect((await viewer.client.rpc("coach_finder_reviews", { p_org: coach.org })).data).toHaveLength(1);
    const list = (await sa.client.rpc("admin_list_reviews")).data as { reported: { id: string }[] };
    expect(list.reported.map((p) => p.id)).toContain(reviewId);
  });

  it("Meldung zurückweisen lässt die Bewertung stehen; Entfernen blendet sie aus und sperrt Änderungen", async () => {
    expect((await sa.client.rpc("admin_moderate_review", { p_review: reviewId, p_action: "keep", p_note: "" })).error).toBeNull();
    expect(await review()).toMatchObject({ status: "approved", reported_at: null });
    expect((await sa.client.rpc("admin_moderate_review", { p_review: reviewId, p_action: "remove_reply", p_note: "" })).error).toBeNull();
    expect((await review()).reply).toBeNull();
    expect((await sa.client.rpc("admin_moderate_review", { p_review: reviewId, p_action: "remove", p_note: "Enthält Gesundheitsdaten Dritter." })).error).toBeNull();
    expect((await viewer.client.rpc("coach_finder_reviews", { p_org: coach.org })).data).toEqual([]);
    expect((await user.client.rpc("submit_coach_review", { p_request: reqId, p_rating: 5, p_body: "", p_show_name: true })).error?.message).toContain("review_removed");
    expect((await user.client.rpc("my_coach_review", { p_request: reqId })).data).toMatchObject({ review: { status: "removed", note: "Enthält Gesundheitsdaten Dritter." } });
  });
});

describe("Nach Ende der Betreuung", () => {
  it("bewerten möglich, eigene Bewertung löschbar", async () => {
    const id2 = await (async () => {
      await coach.client.rpc("end_coaching", { p_request: reqId, p_reason: "" });
      const id = await agreedRequest(user, other);
      await other.client.rpc("link_coach_request", { p_request: id, p_code: user.code });
      await other.client.rpc("end_coaching", { p_request: id, p_reason: "" });
      return id;
    })();
    const r = await user.client.rpc("submit_coach_review", { p_request: id2, p_rating: 5, p_body: "", p_show_name: true });
    expect(r.error).toBeNull();
    const row = (await admin().from("coach_reviews").select("coaching_until, body").eq("id", r.data as string).single()).data!;
    expect(row.coaching_until).not.toBeNull();
    expect(row.body).toBeNull();
    expect((await viewer.client.rpc("delete_my_coach_review", { p_review: r.data as string })).error).not.toBeNull();
    expect((await user.client.rpc("delete_my_coach_review", { p_review: r.data as string })).error).toBeNull();
    // Mehr als 12 Monate nach Ende: nicht mehr
    await admin().from("coach_requests").update({ ended_at: new Date(Date.now() - 400 * 86400_000).toISOString() }).eq("id", id2);
    expect((await user.client.rpc("submit_coach_review", { p_request: id2, p_rating: 5, p_body: "", p_show_name: true })).error?.message).toContain("not_eligible");
  });
});

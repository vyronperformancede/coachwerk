import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/**
 * Coach-Marktplatz Stufe 3: Steckbrief, Prüfung durch Super-Admin, Sichtbarkeit nur für Premium-Selbst-Tracker ab N Coaches.
 * Nur synthetische Daten. Schalter und Mindestanzahl werden gesetzt und danach zurückgesetzt.
 */
let flagBefore = false;
let minBefore: unknown = null;
const setFlag = async (enabled: boolean) =>
  admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });
const setMin = async (count: number) => admin().from("system_settings").upsert({ key: "marketplace.min_listings", value: { count } });
const planId = async (key: string) => (await admin().from("subscription_plans").select("id").eq("key", key).single()).data!.id as string;

async function createSelf(label: string, plan: string) {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: label, account_type: "self" } });
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  await client.auth.signInWithPassword({ email, password });
  const { data: org } = await client.rpc("create_personal_workspace");
  await admin().from("subscriptions").update({ plan_id: await planId(plan), status: "active", trial_end: null }).eq("organization_id", org as string);
  return { id: data.user!.id, client };
}

async function createCoach(label: string): Promise<TestUser & { org: string }> {
  const u = await createUser(label);
  const { data: org, error } = await u.client.rpc("create_organization", { p_name: `Coach ${label}`, p_slug: slug(label) });
  if (error) throw error;
  return { ...u, org: org as string };
}

const complete = (org: string) => ({
  organization_id: org, headline: "Kraft und Ernährung", bio: "Ich begleite dich online.", formats: ["online"],
  focus_areas: ["Kraft"], languages: ["Deutsch"], open_slots: 3, photo_path: `${org}/listing-${randomUUID()}.webp`,
});
const status = async (org: string) => (await admin().from("coach_listings").select("review_status").eq("organization_id", org).single()).data?.review_status;

let coach: Awaited<ReturnType<typeof createCoach>>;
let superAdmin: TestUser;
let premium: Awaited<ReturnType<typeof createSelf>>;
let basic: Awaited<ReturnType<typeof createSelf>>;

beforeAll(async () => {
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  minBefore = (await admin().from("system_settings").select("value").eq("key", "marketplace.min_listings").maybeSingle()).data?.value ?? null;
  await setFlag(true);
  await setMin(100000);
  coach = await createCoach("listing");
  superAdmin = await createSuperAdmin("listing-admin");
  premium = await createSelf("finder-premium", "consumer_premium");
  basic = await createSelf("finder-basic", "consumer_basic");
});
afterAll(async () => {
  await setFlag(flagBefore);
  if (minBefore) await admin().from("system_settings").upsert({ key: "marketplace.min_listings", value: minBefore });
});

describe("Steckbrief und Prüfung", () => {
  it("Veröffentlichen nur vollständig und ab Professional", async () => {
    const inc = await coach.client.from("coach_listings").insert({ organization_id: coach.org, published: true, headline: "x" });
    expect(inc.error?.message).toContain("listing_incomplete");

    const starter = await createCoach("listing-starter");
    await admin().from("subscriptions").update({ plan_id: await planId("starter"), status: "active", trial_end: null }).eq("organization_id", starter.org);
    const s = await starter.client.from("coach_listings").insert({ ...complete(starter.org), published: true });
    expect(s.error?.message).toContain("plan_feature_missing");
  });

  it("Coach kann den Prüfstatus nicht selbst setzen; Veröffentlichen → in Prüfung", async () => {
    expect((await coach.client.from("coach_listings").insert({ ...complete(coach.org), review_status: "approved" })).error).toBeNull();
    expect(await status(coach.org)).toBe("draft");
    expect((await coach.client.from("coach_listings").update({ published: true, review_status: "approved" }).eq("organization_id", coach.org)).error).toBeNull();
    expect(await status(coach.org)).toBe("pending");
  });

  it("nur der Super-Admin prüft; Ablehnung braucht Begründung; Inhaber wird benachrichtigt", async () => {
    expect((await coach.client.rpc("admin_review_listing", { p_org: coach.org, p_approve: true, p_note: "" })).error).not.toBeNull();
    expect((await superAdmin.client.rpc("admin_review_listing", { p_org: coach.org, p_approve: false, p_note: "" })).error?.message).toContain("note_required");
    expect((await superAdmin.client.rpc("admin_review_listing", { p_org: coach.org, p_approve: true, p_note: "" })).error).toBeNull();
    expect(await status(coach.org)).toBe("approved");
    const n = (await admin().from("notifications").select("type_key").eq("user_id", coach.id).eq("type_key", "coach.listing_approved")).data!;
    expect(n.length).toBe(1);
    expect((await superAdmin.client.from("coach_listings").select("organization_id").eq("organization_id", coach.org)).data).toHaveLength(1);
  });

  it("freie Plätze ändern ohne neue Prüfung, Inhalt ändern mit", async () => {
    await coach.client.from("coach_listings").update({ open_slots: 5 }).eq("organization_id", coach.org);
    expect(await status(coach.org)).toBe("approved");
    await coach.client.from("coach_listings").update({ bio: "Neu formuliert." }).eq("organization_id", coach.org);
    expect(await status(coach.org)).toBe("pending");
    await superAdmin.client.rpc("admin_review_listing", { p_org: coach.org, p_approve: true, p_note: "" });
  });

  it("andere Coaches sehen fremde Steckbriefe nicht", async () => {
    const other = await createCoach("listing-other");
    expect((await other.client.from("coach_listings").select("organization_id").eq("organization_id", coach.org)).data).toEqual([]);
    expect((await other.client.rpc("coach_finder_list")).error).not.toBeNull();
    expect((await other.client.rpc("coach_finder_profile", { p_org: coach.org })).data).toBeNull();
  });
});

describe("Coach finden", () => {
  it("erst ab Mindestanzahl sichtbarer Coaches verfügbar", async () => {
    const st = (await premium.client.rpc("coach_finder_status")).data as { available: boolean; entitled: boolean };
    expect(st).toEqual({ available: false, entitled: true });
    // Öffentlich abfragbar (Preis- und Startseite), ohne Details preiszugeben
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    expect((await anon.rpc("marketplace_open")).data).toBe(false);
    expect((await premium.client.rpc("coach_finder_list")).data).toEqual([]);
    expect((await premium.client.rpc("coach_finder_profile", { p_org: coach.org })).data).toBeNull();
  });

  it("Premium sieht freigegebene Coaches mit freien Plätzen; Basic und Coaches nicht", async () => {
    const extra: string[] = [];
    for (let i = 0; i < 4; i++) {
      const c = await createCoach(`listing-x${i}`);
      await c.client.from("coach_listings").insert({ ...complete(c.org), published: true });
      await superAdmin.client.rpc("admin_review_listing", { p_org: c.org, p_approve: true, p_note: "" });
      extra.push(c.org);
    }
    // ohne freie Plätze nicht sichtbar
    const full = await createCoach("listing-full");
    await full.client.from("coach_listings").insert({ ...complete(full.org), published: true, open_slots: 0 });
    await superAdmin.client.rpc("admin_review_listing", { p_org: full.org, p_approve: true, p_note: "" });
    await setMin(5);

    expect(((await premium.client.rpc("coach_finder_status")).data as { available: boolean }).available).toBe(true);
    expect((await createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } }).rpc("marketplace_open")).data).toBe(true);
    const list = (await premium.client.rpc("coach_finder_list")).data as { organizationId: string }[];
    const ids = list.map((l) => l.organizationId);
    expect(ids).toEqual(expect.arrayContaining([coach.org, ...extra]));
    expect(ids).not.toContain(full.org);
    const prof = (await premium.client.rpc("coach_finder_profile", { p_org: coach.org })).data as { headline: string; openSlots: number };
    expect(prof).toMatchObject({ headline: "Kraft und Ernährung", openSlots: 5, videoPath: null });
    expect((await premium.client.rpc("coach_finder_profile", { p_org: full.org })).data).toBeNull();

    expect((await basic.client.rpc("coach_finder_list")).error).not.toBeNull();
    expect((await basic.client.rpc("coach_finder_status")).data).toEqual({ available: true, entitled: false });
    expect((await coach.client.rpc("coach_finder_status")).data).toEqual({ available: false, entitled: false });
  });

  it("Video: Coach lädt hoch, Premium darf ansehen, Basic nicht", async () => {
    const path = `${coach.org}/video-${randomUUID()}.mp4`;
    const up = await coach.client.storage.from("listing-media").upload(path, new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), { contentType: "video/mp4" });
    expect(up.error).toBeNull();
    expect((await premium.client.storage.from("listing-media").createSignedUrl(path, 60)).error).toBeNull();
    expect((await basic.client.storage.from("listing-media").createSignedUrl(path, 60)).error).not.toBeNull();
    const foreign = await premium.client.storage.from("listing-media").upload(`${coach.org}/video-${randomUUID()}.mp4`, new Uint8Array([1]), { contentType: "video/mp4" });
    expect(foreign.error).not.toBeNull();
  });
});

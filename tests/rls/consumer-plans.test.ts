import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * Coach-Marktplatz Stufe 2: Nutzer-Tarife Basic/Plus/Premium, 7-Tage-Test (Basic-Umfang), Schreibsperre im persönlichen Bereich.
 * Nur synthetische Daten. Der Schalter signup.self_tracking wird aktiviert und danach zurückgesetzt.
 */
let flagBefore = false;
const setFlag = async (enabled: boolean) =>
  admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });

async function createSelf(label: string): Promise<TestUser & { org: string; clientId: string }> {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: label, account_type: "self" } });
  if (error) throw error;
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  await client.auth.signInWithPassword({ email, password });
  const { data: org, error: wErr } = await client.rpc("create_personal_workspace");
  if (wErr) throw wErr;
  const c = (await admin().from("clients").select("id").eq("organization_id", org as string).single()).data!;
  return { id: data.user.id, email, client, org: org as string, clientId: c.id };
}

const planId = async (key: string) => (await admin().from("subscription_plans").select("id").eq("key", key).single()).data!.id as string;
const setPlan = async (org: string, key: string, status = "active") =>
  admin().from("subscriptions").update({ plan_id: await planId(key), status, trial_end: null }).eq("organization_id", org);
const measurement = (u: { id: string; org: string; clientId: string }) =>
  ({ id: randomUUID(), organization_id: u.org, client_id: u.clientId, metric_key: "weight", measured_on: "2026-12-11", value: 80, created_by: u.id });
const water = (u: { org: string; clientId: string }) => ({ organization_id: u.org, client_id: u.clientId, log_date: "2026-12-11", ml: 500 });

let user: Awaited<ReturnType<typeof createSelf>>;
let other: Awaited<ReturnType<typeof createSelf>>;
let coach: TestUser;

beforeAll(async () => {
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  await setFlag(true);
  user = await createSelf("consumer-a");
  other = await createSelf("consumer-b");
  coach = await createUser("consumer-coach");
});
afterAll(async () => { await setFlag(flagBefore); });

describe("Tarife", () => {
  it("drei Nutzer-Tarife ohne Preise, getrennt von Coach-Tarifen", async () => {
    const plans = (await admin().from("subscription_plans").select("key, audience, features, plan_prices(amount_cents, stripe_price_id)").eq("audience", "consumer").order("sort")).data!;
    expect(plans.map((p) => p.key)).toEqual(["consumer_basic", "consumer_plus", "consumer_premium"]);
    for (const p of plans) for (const pr of p.plan_prices as { amount_cents: number | null; stripe_price_id: string | null }[]) {
      expect(pr.amount_cents).toBeNull();
      expect(pr.stripe_price_id).toBeNull();
    }
    expect(plans[0].features).toEqual(["self_tracking", "cycle_tracking"]);
    expect(plans[2].features).toContain("coach_finder");
    expect((await admin().from("subscription_plans").select("key").eq("key", "business").single()).data).toBeTruthy();
  });

  it("Nutzer-Tarife lassen sich keiner Coach-Organisation zuordnen und umgekehrt", async () => {
    const { data: org } = await coach.client.rpc("create_organization", { p_name: "Coach Plan Guard", p_slug: slug("cguard") });
    const bad = await admin().from("subscriptions").update({ plan_id: await planId("consumer_plus") }).eq("organization_id", org as string);
    expect(bad.error?.message).toContain("plan_audience_mismatch");
    const bad2 = await admin().from("subscriptions").update({ plan_id: await planId("business") }).eq("organization_id", user.org);
    expect(bad2.error?.message).toContain("plan_audience_mismatch");
  });

  it("Coach-Checkout liefert keine Nutzer-Tarife", async () => {
    const { data: org } = await coach.client.rpc("create_organization", { p_name: "Coach Checkout", p_slug: slug("cchk") });
    const { data, error } = await coach.client.rpc("checkout_price", { p_org: org as string, p_plan: "consumer_plus", p_interval: "month" });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});

describe("Persönliche Rechte und Checkout", () => {
  it("eigene Rechte abrufbar, nur im persönlichen Bereich", async () => {
    const { data, error } = await user.client.rpc("my_personal_entitlements");
    expect(error).toBeNull();
    const e = data as { organizationId: string; personal: boolean; active: boolean; status: string; features: string[]; hasCustomer: boolean };
    expect(e).toMatchObject({ organizationId: user.org, personal: true, active: true, status: "trialing", hasCustomer: false });
    expect(e.features).toEqual(["self_tracking"]);
    expect((await coach.client.rpc("my_personal_entitlements")).error).not.toBeNull();
  });

  it("Checkout-Preis ohne freigegebenen Betrag ist leer; Coach-Tarif und fremde Konten abgelehnt", async () => {
    const r = await user.client.rpc("personal_checkout_price", { p_plan: "consumer_plus", p_interval: "month" });
    expect(r.error).toBeNull();
    expect(r.data).toEqual([]);
    expect((await user.client.rpc("personal_checkout_price", { p_plan: "business", p_interval: "month" })).data).toEqual([]);
    expect((await coach.client.rpc("personal_checkout_price", { p_plan: "consumer_plus", p_interval: "month" })).error).not.toBeNull();
  });
});

describe("Schreibsperre", () => {
  it("Test (Basic): Messwerte ja, Ernährung nein", async () => {
    expect((await user.client.from("body_measurements").insert(measurement(user))).error).toBeNull();
    const w = await user.client.from("water_logs").insert(water(user));
    expect(w.error?.message).toContain("plan_feature_missing");
  });

  it("Plus schaltet Ernährung frei", async () => {
    await setPlan(other.org, "consumer_plus");
    expect((await other.client.from("water_logs").insert(water(other))).error).toBeNull();
    const f = (await other.client.rpc("my_org_features", { p_org: other.org })).data as string[];
    expect(f).toContain("progress_photos");
    expect(f).not.toContain("coach_finder");
  });

  it("abgelaufener Test: Lesen ja, neue Einträge nein", async () => {
    await admin().from("subscriptions").update({ trial_end: new Date(Date.now() - 60_000).toISOString() }).eq("organization_id", user.org);
    const ins = await user.client.from("body_measurements").insert(measurement(user));
    expect(ins.error?.message).toContain("subscription_inactive");
    const read = await user.client.from("body_measurements").select("id").eq("client_id", user.clientId);
    expect(read.error).toBeNull();
    expect((read.data ?? []).length).toBe(1);
  });

  it("Systemprozesse (Service-Role) sind nicht gesperrt", async () => {
    expect((await admin().from("body_measurements").insert({ ...measurement(user), created_by: null })).error).toBeNull();
  });
});

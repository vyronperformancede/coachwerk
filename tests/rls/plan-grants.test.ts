import { beforeAll, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/** Super-Admin vergibt Tarife ohne Stripe und verlängert Testphasen (Begründung, Audit, Stripe-Vorrang). */
vi.mock("server-only", () => ({}));
const SECRET = "whsec_local_test_only";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

let owner: TestUser, other: TestUser, sa: TestUser, saNoMfa: TestUser, org: string, org2: string;
let POST: (r: Request) => Promise<Response>;
const rnd = () => randomUUID().replace(/-/g, "").slice(0, 10);
const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);
const ent = async (o = org) => (await owner.client.rpc("my_entitlements", { p_org: o })).data;

beforeAll(async () => {
  ({ POST } = await import("@/app/api/stripe/webhook/route") as unknown as { POST: typeof POST });
  [owner, other] = await Promise.all(["g-owner", "g-other"].map(createUser));
  sa = await createSuperAdmin("g-super");
  saNoMfa = await createSuperAdmin("g-super-nomfa", { mfa: false });
  org = (await owner.client.rpc("create_organization", { p_name: "Grant Org", p_slug: slug("grant") })).data as string;
  org2 = (await owner.client.rpc("create_organization", { p_name: "Grant Org 2", p_slug: slug("grant2") })).data as string;
});

describe("Tarif ohne Stripe", () => {
  it("nur Super-Admin mit 2FA und mit Begründung", async () => {
    const args = { p_org: org, p_plan: "enterprise", p_until: null as unknown as string, p_reason: "Testzugang Betreiber" };
    expect((await owner.client.rpc("admin_grant_plan", args)).error?.message).toContain("forbidden");
    expect((await other.client.rpc("admin_grant_plan", args)).error?.message).toContain("forbidden");
    expect((await saNoMfa.client.rpc("admin_grant_plan", args)).error?.message).toContain("forbidden");
    expect((await sa.client.rpc("admin_grant_plan", { ...args, p_reason: "kurz" })).error?.message).toContain("reason_required");
    expect((await sa.client.rpc("admin_grant_plan", { ...args, p_plan: "gibtsnicht" })).error?.message).toContain("invalid_plan");
    expect((await sa.client.rpc("admin_grant_plan", { ...args, p_until: day(-1) })).error?.message).toContain("invalid_date");
  });

  it("vergibt Enterprise unbefristet mit allen Funktionen und protokolliert", async () => {
    expect((await sa.client.rpc("admin_grant_plan", { p_org: org, p_plan: "enterprise", p_until: null as unknown as string, p_reason: "Testzugang Betreiber" })).error).toBeNull();
    const e = await ent();
    expect(e).toMatchObject({ active: true, status: "active", plan: "enterprise", manualGrant: true, manualUntil: null, unlimitedClients: true, hasStripe: false });
    expect(e.features).toContain("integrations");
    const log = await admin().from("audit_logs").select("actor_id, metadata").eq("action", "billing.plan_granted").eq("organization_id", org).single();
    expect(log.data).toMatchObject({ actor_id: sa.id, metadata: { reason: "Testzugang Betreiber", plan: "enterprise" } });
    // Kein Umsatz in den Plattformkennzahlen
    const stats = await sa.client.rpc("admin_platform_stats");
    expect(stats.data.subscriptions.manual).toBeGreaterThanOrEqual(1);
  });

  it("befristete Vergabe läuft ab und sperrt dann wie eine abgelaufene Testphase", async () => {
    expect((await sa.client.rpc("admin_grant_plan", { p_org: org2, p_plan: "professional", p_until: day(3), p_reason: "Partnerzugang befristet" })).error).toBeNull();
    expect(await ent(org2)).toMatchObject({ active: true, plan: "professional", maxActiveClients: 25 });
    await admin().from("subscriptions").update({ manual_until: new Date(Date.now() - 1000).toISOString() }).eq("organization_id", org2);
    expect(await ent(org2)).toMatchObject({ active: false, status: "expired", maxActiveClients: 0 });
  });

  it("Testphase verlängern nur im Testtarif, Vergabe beenden nur bei Vergabe", async () => {
    const org3 = (await owner.client.rpc("create_organization", { p_name: "Trial Org", p_slug: slug("trial") })).data as string;
    await admin().from("subscriptions").update({ trial_end: new Date(Date.now() - 86400_000).toISOString() }).eq("organization_id", org3);
    expect((await owner.client.rpc("my_entitlements", { p_org: org3 })).data).toMatchObject({ status: "expired" });
    expect((await sa.client.rpc("admin_extend_trial", { p_org: org3, p_days: 10, p_reason: "Mehr Zeit zum Testen" })).error).toBeNull();
    const e = (await owner.client.rpc("my_entitlements", { p_org: org3 })).data;
    expect(e).toMatchObject({ active: true, status: "trialing", plan: "business" });
    expect(new Date(e.trialEnd).getTime()).toBeGreaterThan(Date.now() + 9 * 86400_000);
    expect((await sa.client.rpc("admin_extend_trial", { p_org: org3, p_days: 400, p_reason: "Zu lange Verlängerung" })).error?.message).toContain("invalid_days");
    expect((await sa.client.rpc("admin_extend_trial", { p_org: org, p_days: 5, p_reason: "Kein Testtarif mehr" })).error?.message).toContain("not_trialing");
    expect((await sa.client.rpc("admin_end_grant", { p_org: org3, p_reason: "Keine Vergabe vorhanden" })).error?.message).toContain("no_grant");
    expect((await sa.client.rpc("admin_end_grant", { p_org: org2, p_reason: "Partnerschaft beendet" })).error).toBeNull();
    expect(await ent(org2)).toMatchObject({ active: false, status: "canceled" });
  });

  it("laufendes Stripe-Abo hat Vorrang: keine Vergabe, und ein neues Stripe-Abo ersetzt die Vergabe", async () => {
    const customer = `cus_Grant${rnd()}`, sub = `sub_Grant${rnd()}`, price = `price_Grant${rnd()}`;
    const { data: plan } = await admin().from("subscription_plans").select("id").eq("key", "starter").single();
    await admin().from("plan_prices").update({ stripe_price_id: price }).eq("plan_id", plan!.id).eq("interval", "month");
    try {
      const payload = JSON.stringify({ object: "event", api_version: "2026-11-18.endive", livemode: false, id: `evt_${rnd()}`, type: "customer.subscription.created", created: Math.floor(Date.now() / 1000),
        data: { object: { id: sub, object: "subscription", customer, status: "active", cancel_at_period_end: false, metadata: { organization_id: org },
          items: { data: [{ price: { id: price }, current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400 }] } } } });
      const res = await POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", body: payload,
        headers: { "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET }) } }) as never);
      expect(await res.json()).toMatchObject({ status: "processed" });
      expect(await ent()).toMatchObject({ plan: "starter", hasStripe: true, manualGrant: false });
      expect((await sa.client.rpc("admin_grant_plan", { p_org: org, p_plan: "enterprise", p_until: null as unknown as string, p_reason: "Trotz Stripe-Abo" })).error?.message).toContain("stripe_subscription_active");
      expect((await sa.client.rpc("admin_end_grant", { p_org: org, p_reason: "Trotz Stripe-Abo" })).error?.message).toContain("stripe_subscription_active");
    } finally {
      await admin().from("plan_prices").update({ stripe_price_id: null }).eq("plan_id", plan!.id).eq("interval", "month");
    }
  });

  it("Abo-Daten bleiben für Organisationen nicht direkt schreibbar", async () => {
    expect((await owner.client.from("subscriptions").update({ manual_grant: true, manual_until: null }).eq("organization_id", org2).select("id")).data ?? []).toEqual([]);
  });
});

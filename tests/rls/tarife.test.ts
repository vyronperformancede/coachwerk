import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";
import { APPROVED_STANDARD_PRICES } from "@/lib/plan-pricing";

/**
 * Tarifauftrag vom 11.12.2026: freigegebene Standardpreise, Veröffentlichungsschalter, Bestandspreise für
 * Webhooks älterer Testabos, Tarifwechsel nach unten mit Platzbegrenzung. Stripe-Ereignisse lokal signiert.
 */
vi.mock("server-only", () => ({}));
const SECRET = "whsec_local_test_only";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const rnd = () => randomUUID().replace(/-/g, "").slice(0, 10);
const now = () => Math.floor(Date.now() / 1000);
const starterMonth = `price_TarifS${rnd()}`;
const starterYear = `price_TarifY${rnd()}`;
const legacyPrice = `price_TarifL${rnd()}`;
let POST: (r: Request) => Promise<Response>;
let owner: TestUser, superAdmin: TestUser, org: string, starterId: string;
const customer = `cus_Tarif${rnd()}`;
const sub = `sub_Tarif${rnd()}`;

function send(event: Record<string, unknown>) {
  const payload = JSON.stringify({ object: "event", api_version: "2026-11-18.endive", livemode: false, ...event });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  return POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", body: payload, headers: { "stripe-signature": header } }) as never);
}
const subEvent = (id: string, created: number, price: string) => ({
  id, type: "customer.subscription.updated", created,
  data: { object: { id: sub, object: "subscription", customer, status: "active", cancel_at_period_end: false, metadata: { organization_id: org },
    items: { data: [{ price: { id: price }, current_period_end: now() + 30 * 86400 }] } } },
});

beforeAll(async () => {
  ({ POST } = await import("@/app/api/stripe/webhook/route") as unknown as { POST: typeof POST });
  owner = await createUser("tarif-owner");
  superAdmin = await createSuperAdmin("tarif-super");
  org = (await owner.client.rpc("create_organization", { p_name: "Tarif Org", p_slug: slug("tarif") })).data as string;
  const { data: plan } = await admin().from("subscription_plans").select("id").eq("key", "starter").single();
  starterId = plan!.id;
  await admin().from("plan_prices").update({ stripe_price_id: starterMonth }).eq("plan_id", starterId).eq("interval", "month");
  await admin().from("plan_prices").update({ stripe_price_id: starterYear }).eq("plan_id", starterId).eq("interval", "year");
});
afterAll(async () => {
  await admin().from("plan_prices").update({ stripe_price_id: null }).eq("plan_id", starterId);
  await admin().from("plan_price_variants").delete().eq("stripe_price_id", legacyPrice);
});

describe("Tarifkatalog", () => {
  it("enthält die sechs freigegebenen Beträge in EUR und Enterprise nur auf Anfrage", async () => {
    const { data } = await anon().from("subscription_plans")
      .select("key, max_active_clients, max_staff, storage_mb, contact_sales, plan_prices(interval, amount_cents, currency, is_active)").order("sort");
    const byKey = Object.fromEntries((data ?? []).map((p) => [p.key, p]));
    for (const [key, amounts] of Object.entries(APPROVED_STANDARD_PRICES)) {
      for (const iv of ["month", "year"] as const) {
        expect(byKey[key].plan_prices.find((x: { interval: string }) => x.interval === iv)).toMatchObject({ amount_cents: amounts[iv], currency: "EUR", is_active: true });
      }
    }
    expect(byKey.starter).toMatchObject({ max_active_clients: 5, max_staff: 1, storage_mb: 2048, contact_sales: false });
    expect(byKey.professional).toMatchObject({ max_active_clients: 25, max_staff: 2, storage_mb: 10240 });
    expect(byKey.business).toMatchObject({ max_active_clients: 100, max_staff: 10, storage_mb: 51200 });
    expect(byKey.enterprise).toMatchObject({ contact_sales: true, max_active_clients: null, max_staff: null, storage_mb: null, plan_prices: [] });
  });

  it("Checkout-Preis entspricht dem Standardpreis je Intervall, Enterprise ohne Self-Service", async () => {
    const m = await owner.client.rpc("checkout_price", { p_org: org, p_plan: "starter", p_interval: "month" });
    expect(m.data?.[0]).toMatchObject({ stripe_price_id: starterMonth, amount_cents: 1999, currency: "EUR", variant: "standard" });
    const y = await owner.client.rpc("checkout_price", { p_org: org, p_plan: "starter", p_interval: "year" });
    expect(y.data?.[0]).toMatchObject({ stripe_price_id: starterYear, amount_cents: 19990, currency: "EUR", variant: "standard" });
    // Ohne Stripe-Zuordnung kein Checkout-Preis (gesperrt)
    expect((await owner.client.rpc("checkout_price", { p_org: org, p_plan: "professional", p_interval: "month" })).data).toEqual([]);
    expect((await owner.client.rpc("checkout_price", { p_org: org, p_plan: "enterprise", p_interval: "month" })).data).toEqual([]);
  });
});

describe("Veröffentlichung der Preise", () => {
  it("ist standardmäßig aus, öffentlich lesbar und nur vom Super-Admin schaltbar", async () => {
    expect((await anon().rpc("billing_prices_published")).data).toBe(false);
    expect((await owner.client.from("system_settings").upsert({ key: "billing.prices_published", value: { enabled: true } }).select("key")).error).not.toBeNull();
    expect((await superAdmin.client.from("system_settings").upsert({ key: "billing.prices_published", value: { enabled: "ja" } })).error?.message).toContain("invalid_setting");
    expect((await superAdmin.client.from("system_settings").upsert({ key: "billing.prices_published", value: { enabled: true } })).error).toBeNull();
    expect((await anon().rpc("billing_prices_published")).data).toBe(true);
    await admin().from("system_settings").update({ value: { enabled: false } }).eq("key", "billing.prices_published");
    expect((await anon().rpc("billing_prices_published")).data).toBe(false);
  });
});

describe("Webhook-Zuordnung und Tarifwechsel", () => {
  it("startet im Business-Test und ordnet Monats- und Jahresabo idempotent zu", async () => {
    expect((await owner.client.rpc("my_entitlements", { p_org: org })).data).toMatchObject({ status: "trialing", plan: "business" });
    await send({ id: `evt_${rnd()}`, type: "checkout.session.completed", created: now(),
      data: { object: { id: `cs_test_${rnd()}`, object: "checkout.session", client_reference_id: org, customer } } });
    const id = `evt_${rnd()}`;
    expect(await (await send(subEvent(id, now(), starterYear))).json()).toMatchObject({ status: "processed" });
    expect(await (await send(subEvent(id, now(), starterYear))).json()).toMatchObject({ status: "duplicate" });
    const { data: rows } = await admin().from("subscriptions").select("interval, stripe_price_id, status").eq("organization_id", org);
    expect(rows).toEqual([{ interval: "year", stripe_price_id: starterYear, status: "active" }]);
    await send(subEvent(`evt_${rnd()}`, now() + 1, starterMonth));
    expect((await admin().from("subscriptions").select("interval").eq("organization_id", org).single()).data!.interval).toBe("month");
  });

  it("Wechsel zu kleinerem Tarif erhält Daten, Platzbegrenzung greift", async () => {
    // Bereits zugeordnet: Starter (5 Plätze). Vorhandene 6 Kunden (System-Import) bleiben erhalten.
    const ids = Array.from({ length: 6 }, () => randomUUID());
    expect((await admin().from("clients").insert(ids.map((id, i) => ({ id, organization_id: org, first_name: `K${i}`, status: "active" })))).error).toBeNull();
    expect((await owner.client.rpc("my_entitlements", { p_org: org })).data).toMatchObject({ plan: "starter", maxActiveClients: 5 });
    expect((await owner.client.from("clients").select("id").eq("organization_id", org)).data).toHaveLength(6);
    expect((await owner.client.from("clients").insert({ organization_id: org, first_name: "Neu", status: "invited" })).error?.message).toContain("plan_limit_clients");
    // Archivierte Kunden zählen nicht
    expect((await owner.client.from("clients").insert({ organization_id: org, first_name: "Archiv", status: "archived" })).error).toBeNull();
  });

  it("ältere Stripe-Preis-IDs (inaktive Bestandspreise) bleiben für Webhooks auflösbar", async () => {
    expect((await admin().from("plan_price_variants").insert({ plan_id: starterId, interval: "month", kind: "legacy", label: "Historischer Testpreis",
      amount_cents: 100, stripe_price_id: legacyPrice, is_active: false })).error).toBeNull();
    expect(await (await send(subEvent(`evt_${rnd()}`, now() + 2, legacyPrice))).json()).toMatchObject({ status: "processed" });
    const { data } = await admin().from("subscriptions").select("plan_id, interval, stripe_price_id").eq("organization_id", org).single();
    expect(data).toEqual({ plan_id: starterId, interval: "month", stripe_price_id: legacyPrice });
    // Inaktive Bestandspreise sind nie Checkout-Preis
    expect((await owner.client.rpc("checkout_price", { p_org: org, p_plan: "starter", p_interval: "month" })).data?.[0]?.stripe_price_id).toBe(starterMonth);
  });
});

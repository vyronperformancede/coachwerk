import { beforeAll, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * Lokale Prüfung des Webhook-Handlers mit lokal signierten, synthetischen Events.
 * Ersetzt KEINEN Test gegen Stripe (Testmodus) – dafür sind echte Testschlüssel nötig.
 */
vi.mock("server-only", () => ({}));
const SECRET = "whsec_local_test_only";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

let POST: (r: Request) => Promise<Response>;
let owner: TestUser, orgId: string, planId: string;
const priceId = `price_Local${randomUUID().replace(/-/g, "").slice(0, 10)}`;
const customerId = `cus_Local${randomUUID().replace(/-/g, "").slice(0, 10)}`;
const subId = `sub_Local${randomUUID().replace(/-/g, "").slice(0, 10)}`;
const evt = () => `evt_${randomUUID().replace(/-/g, "")}`;
const now = () => Math.floor(Date.now() / 1000);

function send(event: Record<string, unknown>, opts: { badSig?: boolean } = {}) {
  const payload = JSON.stringify({ object: "event", api_version: "2026-11-18.endive", livemode: false, ...event });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: opts.badSig ? "whsec_wrong" : SECRET });
  return POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", body: payload, headers: { "stripe-signature": header } }) as never);
}
const subEvent = (id: string, created: number, status: string, extra: Record<string, unknown> = {}) => ({
  id, type: "customer.subscription.updated", created,
  data: { object: { id: subId, object: "subscription", customer: customerId, status, cancel_at_period_end: false, metadata: { organization_id: orgId },
    items: { data: [{ price: { id: priceId }, current_period_end: now() + 30 * 86400 }] }, ...extra } },
});

beforeAll(async () => {
  ({ POST } = await import("@/app/api/stripe/webhook/route") as unknown as { POST: typeof POST });
  owner = await createUser("wh-owner");
  orgId = (await owner.client.rpc("create_organization", { p_name: "Webhook Org", p_slug: slug("wh") })).data as string;
  const { data: plan } = await admin().from("subscription_plans").select("id").eq("key", "professional").single();
  planId = plan!.id;
  // Lokale Test-Preis-ID nur für diesen Test (wird am Ende zurückgesetzt)
  await admin().from("plan_prices").update({ stripe_price_id: priceId }).eq("plan_id", planId).eq("interval", "month");
  return async () => { await admin().from("plan_prices").update({ stripe_price_id: null }).eq("plan_id", planId); };
});

describe("Stripe-Webhook (lokal signiert)", () => {
  it("lehnt ungültige Signatur und Live-Events ab", async () => {
    expect((await send(subEvent(evt(), now(), "active"), { badSig: true })).status).toBe(400);
    expect((await send({ ...subEvent(evt(), now(), "active"), livemode: true })).status).toBe(400);
  });

  it("verknüpft Checkout und übernimmt das Abo idempotent", async () => {
    const co = await send({ id: evt(), type: "checkout.session.completed", created: now(),
      data: { object: { id: "cs_test_1", object: "checkout.session", client_reference_id: orgId, customer: customerId } } });
    expect(co.status).toBe(200);
    const evtId = evt();
    const r1 = await send(subEvent(evtId, now(), "active"));
    expect(await r1.json()).toMatchObject({ status: "processed" });
    const r2 = await send(subEvent(evtId, now(), "active"));
    expect(await r2.json()).toMatchObject({ status: "duplicate" });
    const e = await owner.client.rpc("my_entitlements", { p_org: orgId });
    expect(e.data).toMatchObject({ active: true, status: "active", plan: "professional", hasStripe: true, maxActiveClients: 25 });
  });

  it("erkennt geplante Kündigung über cancel_at (Kundenportal)", async () => {
    const end = now() + 10 * 86400;
    const r = await send(subEvent(evt(), now(), "active", { cancel_at: end, canceled_at: now() }));
    expect(await r.json()).toMatchObject({ status: "processed" });
    const { data } = await admin().from("subscriptions").select("status, cancel_at_period_end, current_period_end").eq("organization_id", orgId).single();
    expect(data).toMatchObject({ status: "active", cancel_at_period_end: true });
    expect(new Date(data!.current_period_end!).getTime()).toBe(end * 1000);
    const back = await send(subEvent(evt(), now() + 1, "active", { cancel_at: null, canceled_at: null }));
    expect(await back.json()).toMatchObject({ status: "processed" });
    const { data: d2 } = await admin().from("subscriptions").select("cancel_at_period_end").eq("organization_id", orgId).single();
    expect(d2!.cancel_at_period_end).toBe(false);
  });

  it("ignoriert veraltete Events (Reihenfolge nicht garantiert)", async () => {
    const r = await send(subEvent(evt(), now() - 3600, "canceled"));
    expect(await r.json()).toMatchObject({ status: "ignored" });
    const { data } = await admin().from("subscriptions").select("status").eq("organization_id", orgId).single();
    expect(data!.status).toBe("active");
  });

  it("Zahlungsausfall → past_due mit Kulanzzeit, Rechnung gespeichert", async () => {
    await send(subEvent(evt(), now() + 5, "past_due"));
    const inv = await send({ id: evt(), type: "invoice.payment_failed", created: now() + 6,
      data: { object: { id: `in_Local${randomUUID().replace(/-/g, "").slice(0, 8)}`, object: "invoice", customer: customerId, number: "TEST-0001", status: "open",
        amount_due: 1000, amount_paid: 0, currency: "eur", attempted: true, period_start: now(), period_end: now() + 86400 } } });
    expect(inv.status).toBe(200);
    const e = await owner.client.rpc("my_entitlements", { p_org: orgId });
    expect(e.data).toMatchObject({ active: true, status: "past_due" });
    const invoices = await owner.client.from("billing_invoices").select("number, status").eq("organization_id", orgId);
    expect(invoices.data).toEqual([{ number: "TEST-0001", status: "open" }]);
  });
});

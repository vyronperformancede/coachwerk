import { beforeAll, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * Connect-Webhook mit lokal signierten, synthetischen Events (kein Test gegen Stripe selbst).
 * Prüft vor allem die Zuordnung: Ein Konto kann nur Forderungen der eigenen Organisation bestätigen.
 */
vi.mock("server-only", () => ({}));
const SECRET = "whsec_local_connect_test_only";
process.env.STRIPE_CONNECT_WEBHOOK_SECRET = SECRET;
process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

let POST: (r: Request) => Promise<Response>;
let owner: TestUser, other: TestUser, orgId: string, otherOrg: string, payId: string;
const rnd = () => randomUUID().replace(/-/g, "").slice(0, 14);
const acct = `acct_${rnd()}`, otherAcct = `acct_${rnd()}`, session = `cs_test_${rnd()}`, intent = `pi_${rnd()}`;
const now = () => Math.floor(Date.now() / 1000);

function send(event: Record<string, unknown>) {
  const payload = JSON.stringify({ object: "event", api_version: "2026-11-18.endive", livemode: false, created: now(), id: `evt_${rnd()}`, ...event });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  return POST(new Request("http://localhost/api/stripe/connect-webhook", { method: "POST", body: payload, headers: { "stripe-signature": header } }) as never);
}
const completed = (account: string, amount: number) => ({
  type: "checkout.session.completed", account,
  data: { object: { id: session, object: "checkout.session", payment_status: "paid", amount_total: amount, payment_intent: intent } },
});

beforeAll(async () => {
  ({ POST } = await import("@/app/api/stripe/connect-webhook/route") as unknown as { POST: typeof POST });
  [owner, other] = await Promise.all([createUser("cw-owner"), createUser("cw-other")]);
  orgId = (await owner.client.rpc("create_organization", { p_name: "Connect Org", p_slug: slug("cw") })).data as string;
  otherOrg = (await other.client.rpc("create_organization", { p_name: "Andere Org", p_slug: slug("cw2") })).data as string;
  await admin().from("payment_accounts").insert([{ organization_id: orgId, stripe_account_id: acct }, { organization_id: otherOrg, stripe_account_id: otherAcct }]);
  const client = randomUUID();
  await admin().from("clients").insert({ id: client, organization_id: orgId, first_name: "K", last_name: "Test" });
  payId = randomUUID();
  await admin().from("coaching_payments").insert({ id: payId, organization_id: orgId, client_id: client, description: "Coaching", amount_cents: 9900, stripe_checkout_session_id: session, checkout_url: "https://checkout.stripe.com/c/pay/x" });
});

describe("Stripe-Connect-Webhook (lokal signiert)", () => {
  it("Kontozustand wird übernommen", async () => {
    await send({ type: "account.updated", account: acct, data: { object: { id: acct, object: "account", charges_enabled: true, payouts_enabled: true, details_submitted: true } } });
    expect((await admin().from("payment_accounts").select("charges_enabled").eq("organization_id", orgId).single()).data!.charges_enabled).toBe(true);
  });

  it("fremdes Konto oder falscher Betrag bestätigt keine Zahlung", async () => {
    expect(await (await send(completed(otherAcct, 9900))).json()).toMatchObject({ status: "ignored" });
    expect(await (await send(completed(acct, 100))).json()).toMatchObject({ status: "ignored" });
    expect((await admin().from("coaching_payments").select("status").eq("id", payId).single()).data!.status).toBe("open");
  });

  it("bezahlte Checkout-Session markiert die Forderung als bezahlt", async () => {
    expect(await (await send(completed(acct, 9900))).json()).toMatchObject({ status: "processed" });
    const p = (await admin().from("coaching_payments").select("status, method, stripe_payment_intent_id, checkout_url").eq("id", payId).single()).data;
    expect(p).toEqual({ status: "paid", method: "stripe", stripe_payment_intent_id: intent, checkout_url: null });
  });

  it("Erstattung über Stripe wird übernommen", async () => {
    await send({ type: "charge.refunded", account: acct, data: { object: { id: `ch_${rnd()}`, object: "charge", payment_intent: intent, amount_refunded: 4900 } } });
    expect((await admin().from("coaching_payments").select("status, refunded_cents").eq("id", payId).single()).data).toEqual({ status: "partially_refunded", refunded_cents: 4900 });
  });
});

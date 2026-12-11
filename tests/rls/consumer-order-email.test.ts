import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug } from "./helpers";

/** Bestellbestätigung (§ 312f BGB) nach Checkout eines Verbraucher-Abos; lokal signierte, synthetische Events. */
vi.mock("server-only", () => ({}));
const SECRET = "whsec_local_test_only";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

let POST: (r: Request) => Promise<Response>;
let flagBefore = false;
const setFlag = (enabled: boolean) => admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });
const id = (p: string) => `${p}${randomUUID().replace(/-/g, "").slice(0, 12)}`;

function checkout(orgId: string, mode: string) {
  const payload = JSON.stringify({ object: "event", api_version: "2026-11-18.endive", livemode: false, id: id("evt_"), type: "checkout.session.completed", created: Math.floor(Date.now() / 1000),
    data: { object: { id: id("cs_test_"), object: "checkout.session", mode, client_reference_id: orgId, customer: id("cus_Local") } } });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  return POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", body: payload, headers: { "stripe-signature": header } }) as never);
}
const orderMails = async (orgId: string) =>
  (await admin().from("email_outbox").select("to_user_id, subject_key, body").eq("organization_id", orgId).eq("subject_key", "emails.order.subject")).data ?? [];

beforeAll(async () => {
  ({ POST } = await import("@/app/api/stripe/webhook/route") as unknown as { POST: typeof POST });
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  await setFlag(true);
});
afterAll(async () => { await setFlag(flagBefore); });

describe("Bestellbestätigung für Verbraucher-Abos", () => {
  it("geht nach dem Checkout an den Selbst-Tracker, mit Links zu Vertragstext und Widerruf", async () => {
    const email = `order-self-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`, password = `T3st!${randomUUID()}`;
    const { data: u } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Order Tester", account_type: "self" } });
    const c = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    await c.auth.signInWithPassword({ email, password });
    const { data: porg, error } = await c.rpc("create_personal_workspace");
    expect(error).toBeNull();
    expect((await checkout(porg as string, "subscription")).status).toBe(200);
    const mails = await orderMails(porg as string);
    expect(mails).toHaveLength(1);
    expect(mails[0].to_user_id).toBe(u.user!.id);
    expect(mails[0].body).toContain("/nutzungsbedingungen");
    expect(mails[0].body).toContain("/widerruf");
    expect(mails[0].body).not.toContain("Order Tester");
  });

  it("nicht für Coach-Organisationen", async () => {
    const owner = await createUser("order-coach");
    const org = (await owner.client.rpc("create_organization", { p_name: "Order Org", p_slug: slug("order") })).data as string;
    expect((await checkout(org, "subscription")).status).toBe(200);
    expect(await orderMails(org)).toHaveLength(0);
  });
});

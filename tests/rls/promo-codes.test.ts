import { beforeAll, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/**
 * Gutscheincodes (Aktionen): öffentliche Vorschau, Super-Admin-RPCs, Einlösung über den Webhook und Auswertung.
 * Keine Aufrufe an Stripe – Stripe-IDs sind synthetisch.
 */
vi.mock("server-only", () => ({}));
const SECRET = "whsec_local_test_only";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
process.env.NEXT_PUBLIC_SUPABASE_URL ??= process.env.SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= process.env.SUPABASE_ANON_KEY;

const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const rid = (p: string) => `${p}_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
const code = () => `T${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
const now = () => Math.floor(Date.now() / 1000);

let POST: (r: Request) => Promise<Response>;
let superAdmin: TestUser;

function send(event: Record<string, unknown>) {
  const payload = JSON.stringify({ object: "event", api_version: "2026-11-18.endive", livemode: false, ...event });
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  return POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", body: payload, headers: { "stripe-signature": header } }) as never);
}

async function createCode(extra: Record<string, unknown> = {}) {
  const c = code();
  const promo = rid("promo");
  const { data, error } = await superAdmin.client.rpc("admin_create_promo_code", {
    p: { code: c.toLowerCase(), campaign: "Instagram Test", audience: "coach", percent_off: 20, duration: "repeating", duration_months: 3,
      livemode: false, stripe_coupon_id: rid("cpn"), stripe_promotion_code_id: promo, ...extra },
  });
  expect(error).toBeNull();
  return { id: data as string, code: c, promo };
}

beforeAll(async () => {
  ({ POST } = await import("@/app/api/stripe/webhook/route") as unknown as { POST: typeof POST });
  superAdmin = await createSuperAdmin("promo-admin");
});

describe("Gutscheincodes", () => {
  it("nur Super-Admins (mit 2FA) legen an, schalten um und sehen die Auswertung", async () => {
    const u = await createUser("promo-user");
    const noMfa = await createSuperAdmin("promo-admin-nomfa", { mfa: false });
    for (const c of [u, noMfa]) {
      expect((await c.client.rpc("admin_create_promo_code", { p: { code: code(), campaign: "x", audience: "all", percent_off: 10, duration: "once", livemode: false, stripe_coupon_id: "c", stripe_promotion_code_id: rid("promo") } })).error).toBeTruthy();
      expect((await c.client.rpc("admin_promo_code_stats")).error).toBeTruthy();
    }
    const { id } = await createCode();
    expect((await u.client.rpc("admin_set_promo_code_active", { p_id: id, p_active: false })).error).toBeTruthy();
    // Tabellen nicht direkt lesbar
    expect((await u.client.from("promo_codes").select("*")).data ?? []).toHaveLength(0);
    expect((await anon().from("promo_code_redemptions").select("*")).data ?? []).toHaveLength(0);
  });

  it("öffentliche Vorschau: nur gültige Codes, ohne Kampagnenname, je Stripe-Modus", async () => {
    const { id, code: c } = await createCode();
    const { data, error } = await anon().rpc("promo_code_preview", { p_code: ` ${c.toLowerCase()} `, p_livemode: false });
    expect(error).toBeNull();
    expect(data).toMatchObject({ code: c, audience: "coach", percentOff: 20, duration: "repeating", durationMonths: 3 });
    expect(JSON.stringify(data)).not.toContain("Instagram");
    expect((await anon().rpc("promo_code_preview", { p_code: c, p_livemode: true })).data).toBeNull();
    // deaktiviert → ungültig
    expect((await superAdmin.client.rpc("admin_set_promo_code_active", { p_id: id, p_active: false })).error).toBeNull();
    expect((await anon().rpc("promo_code_preview", { p_code: c, p_livemode: false })).data).toBeNull();
    // abgelaufen → ungültig
    const old = await createCode({ expires_at: new Date(Date.now() - 1000).toISOString() });
    expect((await anon().rpc("promo_code_preview", { p_code: old.code, p_livemode: false })).data).toBeNull();
  });

  it("Konsistenzregeln: Prozent ODER Betrag, Monate nur bei mehreren Monaten, kein doppelter aktiver Code", async () => {
    const bad = (p: Record<string, unknown>) => superAdmin.client.rpc("admin_create_promo_code", {
      p: { code: code(), campaign: "x", audience: "all", duration: "once", livemode: false, stripe_coupon_id: "c", stripe_promotion_code_id: rid("promo"), ...p },
    });
    expect((await bad({ percent_off: 10, amount_off_cents: 500 })).error).toBeTruthy();
    expect((await bad({})).error).toBeTruthy();
    expect((await bad({ percent_off: 101 })).error).toBeTruthy();
    expect((await bad({ percent_off: 10, duration: "repeating" })).error).toBeTruthy();
    const { code: c } = await createCode();
    expect((await bad({ code: c, percent_off: 10 })).error?.code).toBe("23505");
  });

  it("Webhook hält Einlösung idempotent fest; Auswertung zählt Abo und Umsatz; Höchstzahl sperrt die Vorschau", async () => {
    const owner = await createUser("promo-owner");
    const orgId = (await owner.client.rpc("create_organization", { p_name: "Promo Org", p_slug: slug("promo") })).data as string;
    const { id, code: c, promo } = await createCode({ max_redemptions: 1 });
    const customer = rid("cus"), sub = rid("sub"), cs = `cs_test_${randomUUID().replace(/-/g, "")}`;
    const session = { id: cs, object: "checkout.session", mode: "subscription", client_reference_id: orgId, customer, subscription: sub,
      discounts: [{ coupon: "cpn_x", promotion_code: promo }], total_details: { amount_discount: 1000 } };
    for (let i = 0; i < 2; i++) {
      const r = await send({ id: `evt_${randomUUID().replace(/-/g, "")}`, type: "checkout.session.completed", created: now(), data: { object: session } });
      expect(r.status).toBe(200);
    }
    const { data: rows } = await admin().from("promo_code_redemptions").select("organization_id, stripe_subscription_id, amount_discount_cents").eq("promo_code_id", id);
    expect(rows).toEqual([{ organization_id: orgId, stripe_subscription_id: sub, amount_discount_cents: 1000 }]);
    // Abo läuft, erste Rechnung bezahlt
    await admin().from("subscriptions").update({ status: "active", stripe_subscription_id: sub }).eq("organization_id", orgId);
    await admin().from("billing_invoices").insert({ organization_id: orgId, stripe_invoice_id: rid("in"), status: "paid", amount_due: 3999, amount_paid: 3999 });
    const stats = (await superAdmin.client.rpc("admin_promo_code_stats")).data as { id: string; redemptions: number; activeSubscriptions: number; revenueCents: number; firstDiscountCents: number }[];
    expect(stats.find((s) => s.id === id)).toMatchObject({ redemptions: 1, activeSubscriptions: 1, revenueCents: 3999, firstDiscountCents: 1000 });
    expect((await anon().rpc("promo_code_preview", { p_code: c, p_livemode: false })).data).toBeNull();
  });

  it("fremde Codes (nicht im Admin-Bereich angelegt) werden ignoriert", async () => {
    const owner = await createUser("promo-owner2");
    const orgId = (await owner.client.rpc("create_organization", { p_name: "Promo Org 2", p_slug: slug("promo") })).data as string;
    const cs = `cs_test_${randomUUID().replace(/-/g, "")}`;
    const r = await send({ id: `evt_${randomUUID().replace(/-/g, "")}`, type: "checkout.session.completed", created: now(),
      data: { object: { id: cs, object: "checkout.session", mode: "subscription", client_reference_id: orgId, customer: rid("cus"), discounts: [{ promotion_code: rid("promo") }] } } });
    expect(r.status).toBe(200);
    expect((await admin().from("promo_code_redemptions").select("id").eq("stripe_checkout_session_id", cs)).data).toHaveLength(0);
  });
});

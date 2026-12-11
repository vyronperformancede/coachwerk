import { expect, test, type Page } from "@playwright/test";
import Stripe from "stripe";
import { coachWithOrg, login, service } from "./fixtures";
import { APPROVED_STANDARD_PRICES } from "../../src/lib/plan-pricing";

/**
 * Tarifauftrag 11.12.2026 – Abgleich gegen die Stripe-Sandbox (nur Testmodus). Läuft nur, wenn ein Stripe-Testschlüssel
 * gesetzt ist und `pnpm billing:stripe-sync` die sechs Standardpreise zugeordnet hat; sonst übersprungen.
 * Prüft je Tarif und Intervall: angezeigter Betrag = Betrag der Checkout-Sitzung = Stripe-Preis (EUR, Intervall, Testmodus).
 * Danach je ein Monats- und Jahresabo in der Sandbox bis zur Zuordnung durch den Webhook, inkl. wiederholter Zustellung.
 */
test.describe.configure({ mode: "serial" });
const KEY = process.env.STRIPE_SECRET_KEY ?? "";
const WHSEC = process.env.STRIPE_WEBHOOK_SECRET ?? "";
const stripe = /^(sk|rk)_test_/.test(KEY) ? new Stripe(KEY) : null;
type Iv = "month" | "year";
const PLANS = Object.keys(APPROVED_STANDARD_PRICES) as (keyof typeof APPROVED_STANDARD_PRICES)[];
const orgs: Partial<Record<Iv, { orgId: string; customer?: string }>> = {};

async function synced() {
  const { data } = await service().from("plan_prices").select("stripe_price_id, subscription_plans!inner(contact_sales)").eq("subscription_plans.contact_sales", false);
  return (data ?? []).length === 6 && (data ?? []).every((r) => r.stripe_price_id);
}

async function startCheckout(page: Page, plan: string, iv: Iv) {
  const box = page.locator(`[data-plan="${plan}"] [data-interval="${iv}"]`);
  const shown = Number(await box.locator("[data-amount]").getAttribute("data-amount"));
  const req = page.waitForRequest(/checkout\.stripe\.com/);
  await box.getByRole("button", { name: "Tarif wählen" }).click();
  const url = (await req).url();
  const id = url.match(/cs_test_[A-Za-z0-9]+/)?.[0];
  expect(id, url).toBeTruthy();
  return { shown, session: await stripe!.checkout.sessions.retrieve(id!, { expand: ["line_items.data.price"] }) };
}

for (const iv of ["month", "year"] as const) {
  test(`Checkout-Sitzungen (${iv}) stimmen mit Anzeige und Stripe-Testpreis überein`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop" || !stripe, "Stripe-Testschlüssel fehlt");
    test.skip(!(await synced()), "Stripe-Preise nicht zugeordnet (pnpm billing:stripe-sync)");
    test.setTimeout(120_000);
    // Checkout-Seiten von Stripe nicht laden (in der Sandbox gesperrt) – nur die Sitzung wird geprüft
    await page.route(/checkout\.stripe\.com/, (r) => r.abort());
    const { coach, orgId } = await coachWithOrg(`tarif-${iv}`);
    orgs[iv] = { orgId };
    await login(page, coach.email, coach.password);
    for (const plan of PLANS) {
      await page.goto("/app/einstellungen/abo");
      const { shown, session } = await startCheckout(page, plan, iv);
      const item = session.line_items!.data[0];
      const price = item.price!;
      const { data: row } = await service().from("plan_prices").select("stripe_price_id, subscription_plans!inner(key)").eq("subscription_plans.key", plan).eq("interval", iv).single();
      const expected = APPROVED_STANDARD_PRICES[plan][iv];
      expect(shown).toBe(expected);
      expect(session).toMatchObject({ mode: "subscription", livemode: false, currency: "eur", amount_total: expected, client_reference_id: orgId });
      expect(price).toMatchObject({ id: row!.stripe_price_id, unit_amount: expected, currency: "eur", livemode: false, active: true });
      expect(price.recurring).toMatchObject({ interval: iv, interval_count: 1 });
      orgs[iv]!.customer = session.customer as string;
      console.log(`[tarif] ${plan}/${iv}: angezeigt ${shown}, Stripe ${price.unit_amount} ${price.currency} ${price.recurring?.interval} livemode=${price.livemode} → OK`);
    }
  });
}

for (const iv of ["month", "year"] as const) {
  test(`Sandbox-Abschluss (${iv}) wird über den Webhook genau einmal zugeordnet`, async ({ request }, info) => {
    test.skip(info.project.name !== "desktop" || !stripe || !/^whsec_/.test(WHSEC), "Stripe-Testschlüssel oder Webhook-Secret fehlt");
    test.skip(!orgs[iv]?.customer, "keine Checkout-Sitzung aus dem vorigen Test");
    test.setTimeout(120_000);
    const { orgId, customer } = orgs[iv]!;
    const plan = "professional";
    const { data: row } = await service().from("plan_prices").select("stripe_price_id, subscription_plans!inner(id, key)").eq("subscription_plans.key", plan).eq("interval", iv).single();
    const pm = await stripe!.paymentMethods.attach("pm_card_visa", { customer: customer! });
    const since = Math.floor(Date.now() / 1000) - 5;
    const sub = await stripe!.subscriptions.create({ customer: customer!, items: [{ price: row!.stripe_price_id! }], default_payment_method: pm.id, metadata: { organization_id: orgId } });
    expect(sub.status).toBe("active");
    // Echte Ereignisse aus der Sandbox holen und – wie Stripe – signiert an den Webhook zustellen (zweimal)
    let events: Stripe.Event[] = [];
    for (let i = 0; i < 20 && !events.some((e) => e.type === "invoice.paid"); i++) {
      await new Promise((r) => setTimeout(r, 1500));
      events = (await stripe!.events.list({ created: { gte: since }, limit: 100 })).data
        .filter((e) => (e.data.object as { id?: string; subscription?: string; customer?: string }).customer === customer)
        .reverse();
    }
    expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(["customer.subscription.created", "invoice.paid"]));
    for (const round of [1, 2]) {
      for (const e of events) {
        const payload = JSON.stringify(e);
        const res = await request.post("/api/stripe/webhook", { data: payload, headers: { "content-type": "application/json", "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret: WHSEC }) } });
        expect(res.status(), `${e.type} Runde ${round}`).toBe(200);
        if (round === 2) expect(await res.json()).toMatchObject({ status: "duplicate" });
      }
    }
    const { data: subs } = await service().from("subscriptions").select("status, interval, stripe_subscription_id, stripe_price_id, plan_id").eq("organization_id", orgId);
    expect(subs).toEqual([{ status: "active", interval: iv, stripe_subscription_id: sub.id, stripe_price_id: row!.stripe_price_id, plan_id: (row!.subscription_plans as unknown as { id: string }).id }]);
    const { data: inv } = await service().from("billing_invoices").select("amount_paid, currency, status").eq("organization_id", orgId);
    expect(inv).toEqual([{ amount_paid: APPROVED_STANDARD_PRICES[plan][iv], currency: "EUR", status: "paid" }]);
    console.log(`[tarif] Abschluss ${plan}/${iv}: ${sub.id}, Rechnung ${APPROVED_STANDARD_PRICES[plan][iv]} EUR-Cent bezahlt, Webhook ${events.length} Ereignisse, Wiederholung = duplicate`);
    // Sandbox aufräumen: Testabo beenden
    await stripe!.subscriptions.cancel(sub.id);
  });
}

test("abweichende Stripe-Preis-ID sperrt den Checkout der betroffenen Kombination", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop" || !stripe, "Stripe-Testschlüssel fehlt");
  test.skip(!(await synced()), "Stripe-Preise nicht zugeordnet (pnpm billing:stripe-sync)");
  const { data: rows } = await service().from("plan_prices").select("id, interval, stripe_price_id, subscription_plans!inner(key)").eq("subscription_plans.key", "starter");
  const month = rows!.find((r) => r.interval === "month")!;
  const year = rows!.find((r) => r.interval === "year")!;
  // Jahrespreis-ID am Monatspreis: Betrag und Intervall passen nicht → gesperrt (ID vorübergehend freigeben wegen Eindeutigkeit)
  await service().from("plan_prices").update({ stripe_price_id: null }).eq("id", year.id);
  await service().from("plan_prices").update({ stripe_price_id: year.stripe_price_id }).eq("id", month.id);
  try {
    const { coach } = await coachWithOrg("tarif-mismatch");
    await login(page, coach.email, coach.password);
    await page.goto("/app/einstellungen/abo");
    const box = page.locator('[data-plan="starter"] [data-interval="month"]');
    await expect(box).toContainText("19,99 € / Monat");
    await expect(box.getByRole("button", { name: "Tarif wählen" })).toHaveCount(0);
    await expect(box).toContainText("Derzeit nicht buchbar");
    // Andere Kombinationen bleiben buchbar
    await expect(page.locator('[data-plan="professional"] [data-interval="month"]').getByRole("button", { name: "Tarif wählen" })).toBeVisible();
  } finally {
    await service().from("plan_prices").update({ stripe_price_id: month.stripe_price_id }).eq("id", month.id);
    await service().from("plan_prices").update({ stripe_price_id: year.stripe_price_id }).eq("id", year.id);
  }
});

import { expect, test } from "@playwright/test";
import Stripe from "stripe";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

/**
 * Öffentliche Website im angemeldeten Zustand: keine Registrierungs-/Testaufrufe, laufender Tarif auf /preise
 * als „Aktiv“ markiert, Upgrade nur für höhere Tarife; Tarif-Box im Coach-Menü; Upgrade eines Stripe-Abos
 * über den Bestätigungsdialog im Stripe-Kundenportal (nur Testmodus).
 */
const KEY = process.env.STRIPE_SECRET_KEY ?? "";
const stripe = /^(sk|rk)_test_/.test(KEY) ? new Stripe(KEY) : null;

async function setPlan(orgId: string, plan: string, extra: Record<string, unknown> = {}) {
  const { data: p } = await service().from("subscription_plans").select("id").eq("key", plan).single();
  const { error } = await service().from("subscriptions").update({ plan_id: p!.id, status: "active", trial_end: null, ...extra }).eq("organization_id", orgId);
  if (error) throw error;
}

test("Gäste sehen Registrierung und Testphase", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("header a[href=\"/registrieren\"]").first()).toBeAttached();
  await expect(page.getByRole("banner").getByRole("link", { name: "Zum Portal" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Coach-Konto erstellen" }).first()).toBeVisible();
  await page.goto("/preise");
  await expect(page.locator('[data-plan="starter"]').getByRole("link", { name: "Testphase starten" })).toBeVisible();
});

test("angemeldeter Coach: keine Testaufrufe, aktiver Tarif markiert, Upgrade für höhere Tarife", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "einmal genügt");
  const { coach, orgId } = await coachWithOrg("site-coach");
  await setPlan(orgId, "professional", { manual_grant: true });
  await login(page, coach.email, coach.password);

  for (const path of ["/", "/funktionen", "/fuer-online-coaches", "/preise"]) {
    await page.goto(path);
    await expect(page.getByRole("banner").getByRole("link", { name: "Zum Portal" })).toHaveAttribute("href", "/app");
    await expect(page.getByRole("link", { name: /Kostenlos testen|Coach-Konto erstellen|Testphase starten|Jetzt starten/ })).toHaveCount(0);
  }

  const card = (k: string) => page.locator(`[data-plan="${k}"]`);
  await expect(card("professional")).toHaveAttribute("data-current", "active");
  await expect(card("professional")).toContainText("Aktiv");
  await expect(card("professional").getByRole("link")).toHaveCount(0);
  await expect(card("starter").getByRole("link")).toHaveCount(0);
  await expect(card("business").getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/app/einstellungen/abo#tarife");
  await expect(card("enterprise").getByRole("link", { name: "Angebot anfragen" })).toBeVisible();

  // Tarif-Box im Coach-Menü
  await page.goto("/app");
  const box = page.getByTestId("menu-plan").first();
  await expect(box).toContainText("Professional");
  await expect(box).toContainText("Aktiv");
  await expect(box.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/app/einstellungen/abo#tarife");
});

test("angemeldeter Kunde: keine Registrierung, Portal-Link in die Kunden-App", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "einmal genügt");
  const { orgId, memberId } = await coachWithOrg("site-kunde-coach");
  const client = await clientFor(orgId, memberId, "Kai", "Kunde");
  await login(page, client.user.email, client.user.password);
  await page.goto("/preise");
  await expect(page.getByRole("banner").getByRole("link", { name: "Zum Portal" })).toHaveAttribute("href", "/kunde");
  await expect(page.locator('[data-plan="starter"]').getByRole("link")).toHaveCount(0);
  await expect(page.locator("[data-current]")).toHaveCount(0);
});

test("Upgrade eines laufenden Stripe-Abos öffnet die Bestätigung im Kundenportal", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop" || !stripe, "Stripe-Testschlüssel fehlt");
  test.setTimeout(120_000);
  await page.route(/billing\.stripe\.com/, (r) => r.abort());
  const { coach, orgId } = await coachWithOrg("site-upgrade");
  const { data: price } = await service().from("plan_prices").select("stripe_price_id, subscription_plans!inner(key)").eq("subscription_plans.key", "starter").eq("interval", "month").single();
  test.skip(!price?.stripe_price_id, "Stripe-Preise nicht zugeordnet (pnpm billing:stripe-sync)");
  const customer = await stripe!.customers.create({ metadata: { organization_id: orgId } });
  const pm = await stripe!.paymentMethods.attach("pm_card_visa", { customer: customer.id });
  const sub = await stripe!.subscriptions.create({ customer: customer.id, items: [{ price: price!.stripe_price_id! }], default_payment_method: pm.id, metadata: { organization_id: orgId } });
  try {
    await service().from("stripe_customers").insert({ organization_id: orgId, stripe_customer_id: customer.id });
    await setPlan(orgId, "starter", { stripe_subscription_id: sub.id, stripe_price_id: price!.stripe_price_id, interval: "month", manual_grant: false });
    await login(page, coach.email, coach.password);
    await page.goto("/app/einstellungen/abo");
    await expect(page.locator('[data-plan="starter"]')).toContainText("Aktiv");
    await expect(page.locator('[data-plan="starter"]').getByRole("button", { name: "Upgrade" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tarif wählen" })).toHaveCount(0);
    const req = page.waitForRequest(/billing\.stripe\.com/);
    await page.locator('[data-upgrade="professional:month"]').click();
    expect((await req).url()).toMatch(/billing\.stripe\.com\/p\/session\//);
  } finally {
    await stripe!.subscriptions.cancel(sub.id);
  }
});

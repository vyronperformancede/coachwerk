import { expect, test, devices, type Page } from "@playwright/test";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { coachWithOrg, login, service } from "./fixtures";
import { createE2EUser } from "./admin-setup";

/**
 * Gutscheincodes gegen die Stripe-Sandbox (nur Testmodus): Super-Admin legt Code an → Coupon + Promotion-Code in Stripe,
 * Link ?code= merkt den Code, Abo-Seite zeigt ihn, Checkout-Sitzung trägt den Rabatt, Deaktivieren schaltet ihn in Stripe ab.
 * Ohne Stripe-Testschlüssel bzw. ohne zugeordnete Testpreise übersprungen. Screenshots optional nach $SHOT_DIR.
 */
const KEY = process.env.STRIPE_SECRET_KEY ?? "";
const stripe = /^(sk|rk)_test_/.test(KEY) ? new Stripe(KEY) : null;
const SHOT = process.env.SHOT_DIR;
const shot = async (page: Page, name: string) => { if (SHOT) await page.screenshot({ path: `${SHOT}/${name}.png`, fullPage: false }); };

test("Gutschein: anlegen, per Link merken, im Checkout anwenden, deaktivieren", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop" || !stripe, "Stripe-Testschlüssel fehlt");
  const { data: priced } = await service().from("plan_prices").select("stripe_price_id, subscription_plans!inner(key)").eq("subscription_plans.key", "starter").eq("interval", "month").single();
  test.skip(!priced?.stripe_price_id, "Stripe-Preise nicht zugeordnet (pnpm billing:stripe-sync)");
  test.setTimeout(180_000);
  const code = `E2E${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  // 1) Super-Admin legt den Code an
  const sa = await createE2EUser("promo-admin", { superAdmin: true });
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(sa.email);
  await page.getByLabel("Passwort").fill(sa.password);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await page.getByLabel("Bestätigungscode").fill(sa.totp());
  await page.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByRole("link", { name: "Gutscheine" }).first().click();
  await expect(page.getByRole("heading", { name: "Gutscheincodes" })).toBeVisible();
  await expect(page.getByText("Testmodus: Codes gelten nur für Testzahlungen")).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill(code.toLowerCase());
  await page.getByLabel("Kampagne").fill("Instagram Launch Dezember");
  await page.getByLabel("Gilt für").selectOption("coach");
  await page.getByLabel("Wert").fill("20");
  await page.getByLabel("Max. Einlösungen").fill("100");
  await page.getByRole("button", { name: "Gutschein anlegen" }).click();
  await expect(page.getByText(`Gutschein ${code} angelegt.`)).toBeVisible({ timeout: 30_000 });
  const row = page.locator(`[data-testid="promo-row"][data-code="${code}"]`);
  await expect(row).toContainText("20 % Rabatt für die ersten 3 Monate");
  await expect(row).toContainText("Nur Coach-Tarife · max. 100 Einlösungen · nur Neukunden");

  // In Stripe: Promotion-Code aktiv, Coupon 20 % für 3 Monate, nur auf Coach-Produkte
  const promos = await stripe!.promotionCodes.list({ code, limit: 1, expand: ["data.promotion.coupon.applies_to"] });
  const promo = promos.data[0];
  expect(promo).toMatchObject({ code, active: true, livemode: false, max_redemptions: 100 });
  expect(promo.restrictions.first_time_transaction).toBe(true);
  const coupon = promo.promotion.coupon as Stripe.Coupon;
  expect(coupon).toMatchObject({ percent_off: 20, duration: "repeating", duration_in_months: 3, name: code });
  expect(coupon.applies_to?.products.length).toBeGreaterThanOrEqual(3);

  // 2) Interessent öffnet den Instagram-Link
  const { coach } = await coachWithOrg("promo-coach");
  const ctx = await browser.newContext();
  const cp = await ctx.newPage();
  await cp.goto(`/?code=${code.toLowerCase()}`);
  await expect(cp).toHaveURL(/\/$/);
  await expect(cp.getByTestId("promo-banner")).toContainText(`Gutschein ${code} aktiv: 20 % Rabatt für die ersten 3 Monate`);
  await shot(cp, "2-startseite-hinweis");
  await cp.goto("/preise");
  await expect(cp.getByTestId("promo-banner")).toBeVisible();

  // 3) Abo-Seite: Code wird angezeigt und im Checkout fest hinterlegt
  await login(cp, coach.email, coach.password);
  await cp.goto("/app/einstellungen/abo");
  await expect(cp.getByTestId("promo-active")).toContainText(code);
  await cp.getByTestId("promo-active").scrollIntoViewIfNeeded();
  await shot(cp, "3-abo-seite-code-aktiv");
  await cp.route(/checkout\.stripe\.com/, (r) => r.abort());
  const req = cp.waitForRequest(/checkout\.stripe\.com/);
  await cp.locator('[data-plan="starter"] [data-interval="month"]').getByRole("button", { name: "Tarif wählen" }).click();
  const sessionId = (await req).url().match(/cs_test_[A-Za-z0-9]+/)?.[0];
  expect(sessionId).toBeTruthy();
  const session = await stripe!.checkout.sessions.retrieve(sessionId!);
  expect(session.discounts?.[0]?.promotion_code).toBe(promo.id);
  expect(session.amount_subtotal).toBe(1999);
  expect(session.amount_total).toBe(1599);
  await stripe!.checkout.sessions.expire(sessionId!);

  // Entfernen und wieder eingeben (inkl. Fehlermeldung bei falschem Code)
  await cp.goto("/app/einstellungen/abo");
  await cp.getByRole("button", { name: "Entfernen" }).click();
  await expect(cp.getByText("Gutscheincode einlösen")).toBeVisible();
  await cp.getByText("Gutscheincode einlösen").click();
  await cp.getByTestId("promo-input").fill("GIBTESNICHT");
  await cp.getByRole("button", { name: "Einlösen" }).click();
  await expect(cp.getByText("Dieser Gutscheincode ist ungültig, abgelaufen oder bereits aufgebraucht.")).toBeVisible();
  await shot(cp, "4-abo-seite-falscher-code");
  await cp.getByTestId("promo-input").fill(code.toLowerCase());
  await cp.getByRole("button", { name: "Einlösen" }).click();
  await expect(cp.getByTestId("promo-active")).toContainText(code);

  // Mobile Ansicht der Abo-Seite
  const mctx = await browser.newContext({ ...devices["Pixel 7"], storageState: await ctx.storageState() });
  const mp = await mctx.newPage();
  await mp.goto("/app/einstellungen/abo");
  await mp.getByTestId("promo-active").scrollIntoViewIfNeeded();
  await shot(mp, "5-abo-seite-mobil");
  await mctx.close();

  // 4) Deaktivieren → in Stripe inaktiv, Abo-Seite zeigt den Code nicht mehr
  await page.reload();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "1-admin-gutscheine");
  await row.scrollIntoViewIfNeeded();
  await shot(page, "1b-admin-auswertung");
  await row.getByRole("button", { name: "Deaktivieren" }).click();
  await expect(row.getByText("Deaktiviert")).toBeVisible();
  expect((await stripe!.promotionCodes.retrieve(promo.id)).active).toBe(false);
  await cp.goto("/app/einstellungen/abo");
  await expect(cp.getByTestId("promo-active")).toHaveCount(0);
  await ctx.close();
});

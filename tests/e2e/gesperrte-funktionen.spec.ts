import { expect, test, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { coachWithOrg, login, service } from "./fixtures";

/** Menügruppe aufklappen (wiederholt, falls die Seite noch nicht hydriert ist). */
async function openGroup(nav: Locator, name: string) {
  const btn = nav.getByRole("button", { name: new RegExp(`^${name}`) });
  await expect(async () => {
    if ((await btn.getAttribute("aria-expanded")) !== "true") await btn.click();
    await expect(btn).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass();
}

/** Nicht im Tarif enthaltene Module: sichtbar gesperrt mit Upgrade-Hinweis, Zugriff bleibt serverseitig gesperrt. */
test("Starter-Tarif: gesperrte Menüpunkte zeigen Tarif und Upgrade-Hinweis", async ({ page }, info) => {
  test.setTimeout(120_000);
  const { coach, orgId } = await coachWithOrg("locked-nav");
  const { data: starter } = await service().from("subscription_plans").select("id").eq("key", "starter").single();
  await service().from("subscriptions").update({ plan_id: starter!.id, status: "active", trial_end: null }).eq("organization_id", orgId);

  await login(page, coach.email, coach.password);
  await page.goto("/app");
  if (info.project.name === "mobile") await page.getByRole("button", { name: "Menü öffnen" }).click();
  const nav = page.getByRole("navigation", { name: "Hauptnavigation" }).last();
  // Gesperrte Module stecken in zugeklappten Gruppen
  for (const group of ["Coaching", "Vertrieb & Finanzen", "Auswertung"]) await openGroup(nav, group);

  // Enthaltene Module sind normale Links, gesperrte sind Buttons mit Tarifhinweis
  await expect(nav.getByRole("link", { name: "Kunden", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Ernährung" })).toHaveCount(0);
  const locked = nav.getByRole("button", { name: /^Ernährung – Gesperrt, ab Tarif Professional/ });
  await expect(locked).toBeVisible();
  await expect(nav.locator('[data-locked="automations"]')).toBeVisible();
  await expect(nav.getByRole("button", { name: /^Zahlungen – Gesperrt, ab Tarif Business/ })).toBeVisible();

  await locked.click();
  const dialog = page.getByRole("dialog", { name: "Ernährung freischalten" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Professional");
  await expect(dialog).toContainText("Ernährungstagebuch");
  const a11y = await new AxeBuilder({ page }).include('[data-testid="upgrade-dialog"]').analyze();
  expect(a11y.violations).toEqual([]);
  await dialog.getByRole("link", { name: "Tarife vergleichen" }).click();
  await expect(page).toHaveURL(/\/app\/einstellungen\/abo\?funktion=nutrition/);
  await expect(page.getByText("Verfügbar ab dem Tarif Professional.", { exact: false })).toBeVisible();

  // Direkter Aufruf bleibt gesperrt
  await page.goto("/app/ernaehrung");
  await expect(page).toHaveURL(/\/app\/einstellungen\/abo\?funktion=nutrition/);
});

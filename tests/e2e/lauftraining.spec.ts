import { expect, test } from "@playwright/test";
import { clientFor, coachWithOrg, login } from "./fixtures";

/** Lauftraining: Coach legt Halbmarathon-Plan an, Kundin importiert einen GPX-Lauf zur Planeinheit, Coach sieht ihn. */
test("Laufplan vom Coach, GPX-Import mit Karte und Splits, Ansicht in der Kundenakte", async ({ browser }, info) => {
  test.skip(info.project.name !== "mobile", "Smartphone-Ablauf");
  test.setTimeout(180_000);
  const { coach, orgId, memberId } = await coachWithOrg("lauf-coach");
  const { user, id: clientId } = await clientFor(orgId, memberId, "Lia", "Läuferin");

  const coachPage = await (await browser.newContext({ locale: "de-DE" })).newPage();
  await login(coachPage, coach.email, coach.password);
  await coachPage.goto(`/app/kunden/${clientId}/laufen`);
  await coachPage.getByRole("link", { name: "Laufplan starten" }).click();
  const half = coachPage.getByRole("radio", { name: /Halbmarathon/ });
  await expect(async () => {
    await coachPage.locator("label", { hasText: "Halbmarathon" }).click();
    await expect(half).toBeChecked({ timeout: 1000 });
  }).toPass();
  await coachPage.getByLabel("Zielzeit").fill("1:55:00");
  await coachPage.getByRole("button", { name: "Plan speichern" }).click();
  await expect(coachPage.getByTestId("running-plan-card")).toContainText("Halbmarathon · Einsteiger · 12 Wochen");

  const page = await (await browser.newContext({ locale: "de-DE", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await login(page, user.email, user.password);
  await page.goto("/kunde/laufen");
  const card = page.getByTestId("running-plan-card");
  await expect(card).toContainText("Von deinem Coach erstellt");
  await expect(page.getByTestId("pace-targets")).toContainText("5:27 /km");
  await page.getByRole("link", { name: "GPX importieren" }).click();
  await page.getByTestId("gpx-input").setInputFiles("tests/fixtures/lauf-beispiel.gpx");
  await expect(page.getByText("Aus der GPX-Datei übernommen")).toBeVisible();
  await expect(page.getByLabel("Distanz (km)")).toHaveValue("8.4");
  await page.getByRole("button", { name: "Lauf speichern" }).click();
  await page.waitForURL(/\/kunde\/laufen\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("run-stats")).toContainText("8,4 km");
  await expect(page.getByTestId("run-map")).toBeVisible();
  await expect(page.getByTestId("splits").locator("tbody tr")).toHaveCount(9);
  // Keine seitliche Verschiebung auf dem Smartphone
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await coachPage.goto(`/app/kunden/${clientId}/laufen`);
  await expect(coachPage.getByTestId("run-list")).toContainText("8,4 km");
  await expect(coachPage.getByTestId("running-bests")).toContainText("5 km");
});

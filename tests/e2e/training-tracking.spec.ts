import { expect, test } from "@playwright/test";
import { clientFor, coachWithOrg, login } from "./fixtures";

/**
 * Freies Training auf dem Smartphone: Übungsauswahl zeigt, was schon im Training ist,
 * versehentlich hinzugefügte Übungen lassen sich entfernen, und ein verlassenes Training
 * lässt sich auf der Trainingsseite fortsetzen.
 */
test("Freies Training: Auswahl schließt, Übung entfernen, Training fortsetzen", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "Smartphone-Ablauf");
  const { orgId, memberId } = await coachWithOrg("tt-coach");
  const { user } = await clientFor(orgId, memberId, "Tina", "Tracker");
  await login(page, user.email, user.password);

  await page.goto("/kunde/training");
  await page.getByRole("link", { name: "Freies Training" }).click();
  await expect(page).toHaveURL(/session\?id=/);

  await page.getByRole("button", { name: "Übung hinzufügen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Übung suchen …").fill("Bankdrücken");
  const bench = dialog.getByRole("button", { name: /^Bankdrücken Brust/ });
  await bench.click();
  // Fenster schließt nach dem Hinzufügen
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("exercise-0")).toContainText("Bankdrücken");

  // Erneut öffnen: bereits hinzugefügte Übung ist markiert
  await page.getByRole("button", { name: "Übung hinzufügen" }).click();
  await dialog.getByLabel("Übung suchen …").fill("Bankdrücken");
  await expect(bench.getByText("Im Training")).toBeVisible();
  await bench.click();
  await expect(dialog).toBeHidden();

  // Seite lässt sich nicht seitlich verschieben
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // Doppelte Übung wieder entfernen (leer → ohne Rückfrage)
  await expect(page.getByTestId("exercise-1")).toBeVisible();
  await page.getByTestId("exercise-1").getByRole("button", { name: "Übung entfernen" }).click();
  await expect(page.getByTestId("exercise-1")).toHaveCount(0);

  // Mit Eingaben → erst Rückfrage
  const ex = page.getByTestId("exercise-0");
  await ex.getByLabel("kg 1").fill("60");
  await ex.getByRole("button", { name: "Übung entfernen" }).click();
  await expect(ex.getByRole("alertdialog")).toContainText("mit allen Sätzen");
  await ex.getByRole("button", { name: "Abbrechen" }).click();
  await expect(ex.getByLabel("kg 1")).toHaveValue("60");

  // Stand ist gespeichert und lässt sich fortsetzen
  await page.waitForTimeout(2500);
  const url = page.url();
  await page.goto("/kunde/training");
  await page.getByRole("link", { name: "Training fortsetzen" }).first().click();
  await expect(page).toHaveURL(url);
  await expect(page.locator("[data-testid^=exercise-]")).toHaveCount(1);
  await expect(page.getByTestId("exercise-0").getByLabel("kg 1")).toHaveValue("60");
});

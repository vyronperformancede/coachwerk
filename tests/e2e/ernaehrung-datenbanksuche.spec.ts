import { expect, test } from "@playwright/test";
import { clientFor, coachWithOrg, login } from "./fixtures";

/**
 * Kunden/Selbst-Tracker ohne Lebensmittel in der Organisation finden Produkte über die Lebensmitteldatenbank.
 * Erwartet einen Open-Food-Facts-Mock unter OPEN_FOOD_FACTS_BASE_URL (Produkt „Haferflocken zart“, 372 kcal/100 g).
 */
test("Leere Organisation: Haferflocken über die Lebensmitteldatenbank finden und eintragen", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile" || !process.env.E2E_OFF_MOCK);
  const { orgId, memberId } = await coachWithOrg("off-search");
  const { user } = await clientFor(orgId, memberId, "Hanna", "Hafer");
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Haferflocken");
  await expect(dialog.getByText("Nicht in deinen gespeicherten Lebensmitteln.", { exact: false })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/1-suche-leer.png` });
  await dialog.getByRole("button", { name: /in der Lebensmitteldatenbank suchen/ }).click();
  await expect(dialog.getByText("Lebensmitteldatenbank (Open Food Facts)")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/2-datenbank-treffer.png` });
  await dialog.getByRole("button", { name: /Haferflocken zart/ }).click();
  await expect(dialog.getByLabel("Menge")).toHaveValue("40");
  await dialog.getByLabel("Menge").fill("50");
  await dialog.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("186 kcal").first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/3-eingetragen.png` });

  // Danach ist das Produkt eigenes Lebensmittel und erscheint sofort bei der normalen Suche
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Hafer");
  await expect(page.getByRole("dialog").getByRole("button", { name: /Haferflocken zart/ })).toBeVisible();
});

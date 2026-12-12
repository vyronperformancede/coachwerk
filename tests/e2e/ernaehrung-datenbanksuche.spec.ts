import { expect, test } from "@playwright/test";
import { clientFor, coachWithOrg, login } from "./fixtures";

/**
 * Kunden/Selbst-Tracker ohne Lebensmittel in der Organisation finden Produkte über die Lebensmitteldatenbank.
 * Erwartet einen Open-Food-Facts-Mock unter OPEN_FOOD_FACTS_BASE_URL (Produkt „Haferflocken zart“, 372 kcal/100 g).
 */
test("Grunddatenbank: Haferflocken erscheinen beim Tippen und lassen sich mit Portion eintragen", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const { orgId, memberId } = await coachWithOrg("bls-search");
  const { user } = await clientFor(orgId, memberId, "Bea", "Basis");
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Haferflocken");
  await expect(dialog.getByText("Grundnahrungsmittel", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Haferflocken 348 kcal/ })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/bls-1-suche.png` });
  await dialog.getByRole("button", { name: /^Haferflocken 348 kcal/ }).click();
  await expect(dialog.getByLabel("Menge")).toHaveValue("40");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/bls-2-menge.png` });
  await dialog.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("139.2 kcal").or(page.getByTestId("slot-breakfast").getByText("139 kcal")).first()).toBeVisible();

  // Danach ist es ein eigenes Lebensmittel (kein Duplikat bei erneuter Auswahl)
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Haferfl");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Haferflocken 348 kcal/ })).toHaveCount(1);

  // Tippfehler und Türkisch
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Brokoli");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Brokkoli/ })).toBeVisible();
});

test("Leere Organisation: Markenprodukt über die Lebensmitteldatenbank finden und eintragen", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile" || !process.env.E2E_OFF_MOCK);
  const { orgId, memberId } = await coachWithOrg("off-search");
  const { user } = await clientFor(orgId, memberId, "Hanna", "Hafer");
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Testmühle");
  await expect(dialog.getByText("Nichts gefunden.", { exact: false })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/1-suche-leer.png` });
  await dialog.getByRole("button", { name: /Markenprodukte suchen/ }).click();
  await expect(dialog.getByText("Markenprodukte (Open Food Facts)")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/2-datenbank-treffer.png` });
  await dialog.getByRole("button", { name: /Haferflocken zart/ }).click();
  await expect(dialog.getByLabel("Menge")).toHaveValue("40");
  await dialog.getByLabel("Menge").fill("50");
  await dialog.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("186 kcal").first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/3-eingetragen.png` });

  // Danach ist das Produkt eigenes Lebensmittel und erscheint sofort bei der normalen Suche
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Testmühle");
  await expect(page.getByRole("dialog").getByRole("button", { name: /Haferflocken zart/ })).toBeVisible();
});

test("Coach: Grundnahrungsmittel als Rezeptzutat übernehmen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  const { coach } = await coachWithOrg("bls-coach");
  await login(page, coach.email, coach.password);
  await page.goto("/app/ernaehrung/rezepte/neu");
  await page.getByRole("button", { name: "Zutat hinzufügen" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Lebensmittel suchen …").fill("Banane");
  await picker.getByRole("button", { name: /^Banane 79 kcal/ }).click();
  await expect(picker.getByTestId("item-quantity")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/bls-3-coach-rezept.png` });
  await picker.getByRole("button", { name: /Hinzufügen/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Banane").first()).toBeVisible();
});

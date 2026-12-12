import { expect, test } from "@playwright/test";
import { clientFor, coachWithOrg, login, service } from "./fixtures";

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
  await expect(dialog.getByLabel("Menge")).toHaveValue("1");
  await expect(dialog.getByRole("button", { name: "1 Portion (40 g)" })).toHaveAttribute("aria-pressed", "true");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/bls-2-menge.png` });
  await dialog.getByRole("button", { name: "Zu Frühstück hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("139.2 kcal").or(page.getByTestId("slot-breakfast").getByText("139 kcal")).first()).toBeVisible();

  // Danach ist es ein eigenes Lebensmittel (kein Duplikat bei erneuter Auswahl)
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Haferfl");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Haferflocken 348 kcal/ })).toHaveCount(1);

  // Tippfehler und Türkisch
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Brokoli");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Brokkoli \d/ })).toBeVisible();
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
  await dialog.getByRole("button", { name: /Markenprodukte online suchen/ }).click();
  await expect(dialog.getByText("Markenprodukte (Open Food Facts)")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/2-datenbank-treffer.png` });
  await dialog.getByRole("button", { name: /^Haferflocken zart/ }).first().click();
  await dialog.getByRole("button", { name: "Gramm" }).click();
  await expect(dialog.getByLabel("Menge")).toHaveValue("40");
  await dialog.getByLabel("Menge").fill("50");
  await dialog.getByRole("button", { name: "Zu Frühstück hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("186 kcal").first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/3-eingetragen.png` });

  // Danach ist das Produkt eigenes Lebensmittel und erscheint sofort bei der normalen Suche
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("Testmühle");
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Haferflocken zart Testmühle/ })).toBeVisible();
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

test("Tagebuch: Tagesziel, Ein-Tipp-Plus, Portion ändern, Schnelleintrag, Zuletzt und Mahlzeit von gestern", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const { orgId, memberId } = await coachWithOrg("diary-v2");
  const { user } = await clientFor(orgId, memberId, "Toni", "Tagebuch");
  await login(page, user.email, user.password);

  // Eigenes Tagesziel
  await page.goto("/kunde/ernaehrung/einstellungen");
  await page.getByLabel("Kalorien (kcal)").fill("2000");
  await page.getByLabel("Protein (g)").fill("150");
  await page.getByRole("button", { name: "Ziele speichern" }).click();
  await expect(page.getByText("Änderungen gespeichert.")).toBeVisible();
  await page.goto("/kunde/ernaehrung");
  await expect(page.getByTestId("ring-value")).toHaveText("2.000");

  // Gestern: Schnelleintrag (nur Kalorien) im Frühstück
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  await page.goto(`/kunde/ernaehrung?date=${yesterday}`);
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Nur Kalorien eintragen" }).click();
  await dialog.getByLabel("Bezeichnung (optional)").fill("Bäckerei");
  await dialog.getByLabel("Kalorien (kcal)").fill("300");
  await dialog.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("300 kcal").first()).toBeVisible();

  // Heute: Ein-Tipp-Plus aus der Suche (übliche Portion 40 g)
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Haferflocken");
  await dialog.getByRole("button", { name: "Haferflocken direkt hinzufügen" }).click();
  const breakfast = page.getByTestId("slot-breakfast");
  await expect(breakfast.getByText("1 × 1 Portion", { exact: false })).toBeVisible();
  await expect(page.getByTestId("ring-value")).toHaveText("1.861");

  // Portion ändern: 3 × 1 EL
  await breakfast.getByRole("button", { name: "Eintrag bearbeiten: Haferflocken" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "1 EL (10 g)" }).click();
  await dialog.getByRole("button", { name: "Mehr" }).click();
  await dialog.getByRole("button", { name: "Mehr" }).click();
  await expect(dialog.getByText("= 30 g")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/t2-portion.png` });
  await dialog.getByRole("button", { name: "Änderung speichern" }).click();
  await expect(breakfast.getByText("3 × 1 EL", { exact: false })).toBeVisible();
  await expect(breakfast.getByText("104 kcal").first()).toBeVisible();

  // Mahlzeit von gestern übernehmen
  await breakfast.getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Haferflocken direkt hinzufügen" })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/t2-hinzufuegen.png` });
  await dialog.getByRole("button", { name: "Frühstück von gestern" }).click();
  await expect(breakfast.getByText("Bäckerei")).toBeVisible();

  // Zuletzt verwendet: Ein-Tipp-Plus übernimmt die zuletzt gewählte Menge
  await page.getByTestId("slot-lunch").getByRole("button", { name: /Zu Mittagessen hinzufügen/ }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Zuletzt" }).click();
  await dialog.getByRole("button", { name: "Haferflocken direkt hinzufügen" }).click();
  await expect(page.getByTestId("slot-lunch").getByText("3 × 1 EL", { exact: false })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/t2-tagebuch.png`, fullPage: true });
});

test("Markenprodukte aus dem lokalen Auszug erscheinen beim Tippen und per Barcode", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  const { error } = await service().from("brand_foods").upsert([
    { barcode: "40000000801", name: "Prüfmüsli Beere", brand: "Prüfhof", unit: "g", kcal: 380, protein_g: 9, carbs_g: 62, fat_g: 8, fiber_g: 8, serving_size: 50, serving_label: "1 Schale (50 g)", sold_de: true, sold_tr: false, scans: 30 },
  ]);
  expect(error).toBeNull();
  const { orgId, memberId } = await coachWithOrg("brand-local");
  const { user } = await clientFor(orgId, memberId, "Mara", "Marke");
  await login(page, user.email, user.password);
  await page.goto("/kunde/ernaehrung");
  await page.getByTestId("slot-breakfast").getByRole("button", { name: /Zu Frühstück hinzufügen/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("prüfhof beere");
  await expect(dialog.getByText("Markenprodukte", { exact: true })).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/off-1-suche.png` });
  await dialog.getByRole("button", { name: /^Prüfmüsli Beere Prüfhof/ }).click();
  await expect(dialog.getByRole("button", { name: "1 Schale (50 g)" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Zu Frühstück hinzufügen" }).click();
  await expect(page.getByTestId("slot-breakfast").getByText("190 kcal").first()).toBeVisible();

  // Barcode wird zuerst im lokalen Auszug gesucht (kein Aufruf bei Open Food Facts nötig)
  await page.getByTestId("slot-snack").getByRole("button", { name: /Zu Snack hinzufügen/ }).click();
  await page.getByRole("dialog").getByLabel("Lebensmittel suchen …").fill("40000000801");
  await page.getByRole("dialog").getByRole("button", { name: "Barcode suchen" }).click();
  await expect(page.getByRole("dialog").getByText("Prüfmüsli Beere")).toBeVisible();
});

import { expect, test, type Locator, type Page } from "@playwright/test";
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

const orderHrefs = (card: Locator) => card.locator("li").evaluateAll((els) => els.map((e) => e.getAttribute("data-href")));
const navLabels = async (nav: Locator) =>
  (await nav.locator("li").allInnerTexts()).map((s) => s.split("\n")[0].trim()).filter(Boolean);

async function openNav(page: Page, mobile: boolean) {
  if (mobile) await page.getByRole("button", { name: "Menü öffnen" }).click();
  return page.getByRole("navigation", { name: "Hauptnavigation" }).last();
}

/** Persönliche Menü-Reihenfolge: Einstellungen → Speichern → Seitenleiste/mobiles Menü → Standard wiederherstellen. */
test("Coach sortiert die Menüpunkte in den Einstellungen (inkl. gesperrter Module)", async ({ page }, info) => {
  test.setTimeout(120_000);
  const mobile = info.project.name === "mobile";
  const { coach, orgId } = await coachWithOrg("nav-order");
  const { data: starter } = await service().from("subscription_plans").select("id").eq("key", "starter").single();
  await service().from("subscriptions").update({ plan_id: starter!.id, status: "active", trial_end: null }).eq("organization_id", orgId);

  await login(page, coach.email, coach.password);
  await page.goto("/app/einstellungen");
  const card = page.getByTestId("nav-order");
  await expect(card).toBeVisible();
  expect((await orderHrefs(card)).slice(0, 2)).toEqual(["/app", "/app/kunden"]);
  // Gesperrtes Modul ist sortierbar und als gesperrt gekennzeichnet
  await expect(card.locator('[data-href="/app/ernaehrung"]')).toBeVisible();

  // Abschnitte wie im Menü; verschoben wird innerhalb eines Abschnitts
  await expect(card.locator('[data-section="coaching"] li').first()).toHaveAttribute("data-href", "/app/training");
  // „Ernährung“ (gesperrt) an den Anfang der Gruppe Coaching, „Dashboard“ eine Position nach unten
  const nutritionUp = card.getByRole("button", { name: "Ernährung nach oben" });
  while (await nutritionUp.isEnabled()) await nutritionUp.click();
  await card.getByRole("button", { name: "Dashboard nach unten" }).click();
  await expect(page.getByText("Nicht gespeicherte Änderungen")).toBeVisible();
  const a11y = await new AxeBuilder({ page }).include('[data-testid="nav-order"]').analyze();
  expect(a11y.violations).toEqual([]);
  const section = page.locator("#menue");
  await section.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(section.getByText("Änderungen gespeichert.")).toBeVisible();
  await expect(page.getByText("Nicht gespeicherte Änderungen")).toHaveCount(0);

  // Direkt nach dem Speichern (ohne Neuladen) lässt sich der Standard wiederherstellen
  await section.getByRole("button", { name: "Standard wiederherstellen" }).click();
  await expect(section.getByText("Standardreihenfolge wiederhergestellt.")).toBeVisible();
  expect((await orderHrefs(card)).slice(0, 2)).toEqual(["/app", "/app/kunden"]);
  await expect(section.getByRole("button", { name: "Standard wiederherstellen" })).toHaveCount(0);
  // Erneut sortieren und speichern, dazu die Gruppe „Verwaltung“ ganz nach oben
  while (await nutritionUp.isEnabled()) await nutritionUp.click();
  await card.getByRole("button", { name: "Dashboard nach unten" }).click();
  const adminUp = card.getByRole("button", { name: "Gruppe Verwaltung nach oben" });
  while (await adminUp.isEnabled()) await adminUp.click();
  expect(await card.locator("section").evaluateAll((els) => els.map((e) => e.getAttribute("data-section")))).toEqual(
    ["main", "admin", "coaching", "content", "sales", "insights", "footer"]);
  await section.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(section.getByText("Änderungen gespeichert.")).toBeVisible();

  await page.goto("/app");
  let nav = await openNav(page, mobile);
  expect((await navLabels(nav)).slice(0, 2)).toEqual(["Kunden", "Dashboard"]);
  await openGroup(nav, "Coaching");
  // Gruppenreihenfolge im Menü
  expect(await nav.locator("[data-nav-group]").evaluateAll((els) => els.map((e) => e.getAttribute("data-nav-group")))).toEqual(
    ["admin", "coaching", "content", "sales", "insights"]);
  const coaching = nav.locator('[data-nav-group="coaching"] ul');
  expect((await navLabels(coaching)).slice(0, 2)).toEqual(["Ernährung", "Training"]);
  // Sperre bleibt bestehen
  await expect(nav.getByRole("button", { name: /^Ernährung – Gesperrt/ })).toBeVisible();

  // Standard wiederherstellen
  await page.goto("/app/einstellungen");
  await page.getByRole("button", { name: "Standard wiederherstellen" }).click();
  await expect(page.getByText("Standardreihenfolge wiederhergestellt.")).toBeVisible();
  await page.goto("/app");
  nav = await openNav(page, mobile);
  expect((await navLabels(nav)).slice(0, 2)).toEqual(["Dashboard", "Kunden"]);
  expect(await nav.locator("[data-nav-group]").first().getAttribute("data-nav-group")).toBe("coaching");
});

/** Coach-Menü: Gruppen klappen auf, „?“ zeigt eine Kurzerklärung mit Link ins Hilfe-Center. */
test("Coach-Menü: Gruppen und Kurzerklärung per Fragezeichen", async ({ page }, info) => {
  test.setTimeout(120_000);
  const mobile = info.project.name === "mobile";
  const { coach } = await coachWithOrg("nav-help");
  await login(page, coach.email, coach.password);
  await page.goto("/app/vorlagen");
  const nav = await openNav(page, mobile);
  // Gruppe der aktuellen Seite ist offen, andere sind zu
  await expect(nav.getByRole("button", { name: /^Coaching/ })).toHaveAttribute("aria-expanded", "true");
  await expect(nav.getByRole("button", { name: /^Verwaltung/ })).toHaveAttribute("aria-expanded", "false");
  await expect(nav.getByRole("link", { name: "Team" })).toHaveCount(0);
  await openGroup(nav, "Verwaltung");
  await expect(nav.getByRole("link", { name: "Team" })).toBeVisible();

  const help = nav.getByRole("button", { name: "Was ist „Vorlagen-Bibliothek“?" });
  await help.click();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  const note = nav.getByRole("note");
  await expect(note).toContainText("Fertige Trainings- und Ernährungspläne");
  await expect(note.getByRole("link", { name: "Mehr in der Hilfe" })).toHaveAttribute("href", "/hilfe/coach/vorlagen-bibliothek");
  const a11y = await new AxeBuilder({ page }).include('nav[aria-label="Hauptnavigation"]').analyze();
  expect(a11y.violations).toEqual([]);
  // Kein seitliches Scrollen im Menü
  expect(await nav.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  // Geöffnete Gruppen merkt sich das Gerät
  await page.goto("/app");
  const again = await openNav(page, mobile);
  await expect(again.getByRole("button", { name: /^Verwaltung/ })).toHaveAttribute("aria-expanded", "true");
});

/** Ernährungsplan: Klick auf ein Lebensmittel öffnet direkt die Mengeneingabe (Menge + Einheit). */
test("Lebensmittel wählen öffnet die Mengeneingabe statt 100 g zu übernehmen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  test.setTimeout(120_000);
  const { coach, orgId } = await coachWithOrg("qty");
  await service().from("foods").insert([
    { organization_id: orgId, name: "Synthflocken", kcal: 400, protein_g: 10, carbs_g: 60, fat_g: 5 },
    { organization_id: orgId, name: "Synthriegel", kcal: 500, protein_g: 20, carbs_g: 50, fat_g: 20, serving_size: 40 },
  ]);
  await login(page, coach.email, coach.password);
  await page.goto("/app/ernaehrung");
  await page.getByRole("button", { name: "Neuer Ernährungsplan" }).click();
  await page.getByLabel("Name").fill("Mengen-Test");
  await page.getByRole("button", { name: "Neuer Ernährungsplan" }).click();
  await page.getByRole("button", { name: "Tagestyp hinzufügen" }).click();
  await page.getByRole("button", { name: "Mahlzeit hinzufügen" }).click();
  const meal = page.getByTestId("meal-0");
  await meal.getByRole("button", { name: "Lebensmittel/Rezept hinzufügen" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Lebensmittel suchen …").fill("Synth");

  // Ohne Packungsportion: Vorschlag 100 g, Eingabe mit Komma
  await dialog.getByRole("button", { name: /Synthflocken/ }).click();
  const amount = dialog.getByLabel("Menge", { exact: true });
  await expect(amount).toHaveValue("100");
  await expect(amount).toBeFocused();
  await expect(meal.getByLabel("Menge Synthflocken")).toHaveCount(0);
  await amount.fill("0");
  await expect(dialog.getByRole("button", { name: "Hinzufügen", exact: true })).toBeDisabled();
  await amount.fill("62,5");
  await expect(dialog.getByTestId("item-quantity")).toContainText("250 kcal");
  const a11y = await new AxeBuilder({ page }).include('[data-testid="item-quantity"]').analyze();
  expect(a11y.violations).toEqual([]);
  await amount.press("Enter");
  await expect(meal.getByLabel("Menge Synthflocken")).toHaveValue("62.5");

  // Mit Packungsportion: Einheit „Portion“ wird in g umgerechnet
  await dialog.getByLabel("Lebensmittel suchen …").fill("Synthriegel");
  await dialog.getByRole("button", { name: /Synthriegel/ }).click();
  await expect(amount).toHaveValue("40");
  await dialog.getByLabel("Einheit").selectOption("serving");
  await amount.fill("2");
  await expect(dialog.getByTestId("item-quantity")).toContainText("entspricht 80 g");
  await dialog.getByRole("button", { name: "Hinzufügen", exact: true }).click();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(meal.getByLabel("Menge Synthriegel")).toHaveValue("80");
  await expect(meal.getByText("400 kcal").first()).toBeVisible();
});
